-- Documents (both ways) and secure messaging.
--
-- Files live in one private bucket. A file can be read only when the reader
-- can see its row in public.documents, so the documents policies decide
-- access to the files too. Patient uploads wait in quarantine until staff
-- (or a virus scanner) release them; practice documents can be held back by
-- the clinician until the result has been discussed (PAIA s61).

create table public.documents (
  id              uuid primary key default gen_random_uuid(),
  patient_id      uuid references public.patients (id),       -- empty for uploads made before linking
  submission_id   uuid references public.form_submissions (id),
  direction       text not null check (direction in ('to_patient', 'from_patient')),
  category        text not null check (category in (
                    'report', 'letter', 'result', 'imaging', 'referral', 'id_document',
                    'medical_aid_card', 'invoice', 'education', 'sick_note', 'prescription', 'other')),
  title           text not null check (char_length(title) between 1 and 200),
  storage_path    text not null unique,
  mime_type       text not null,
  size_bytes      bigint not null check (size_bytes > 0 and size_bytes <= 20971520),
  status          text not null default 'quarantine' check (status in ('quarantine', 'available', 'rejected')),
  clinician_hold  boolean not null default false,
  uploaded_by     uuid not null default auth.uid(),
  released_by     uuid references public.profiles (id),
  released_at     timestamptz,
  voided_at       timestamptz,
  void_reason     text,
  created_at      timestamptz not null default now()
);
create index documents_patient on public.documents (patient_id, created_at desc);

alter table public.documents enable row level security;
revoke all on public.documents from anon, authenticated;
grant select, insert, update on public.documents to authenticated;

-- Patients see what they sent, and what the practice has released to them.
create policy "documents: own" on public.documents
  for select to authenticated
  using (
    uploaded_by = (select auth.uid())
    or (
      patient_id in (select private.my_patient_ids())
      and direction = 'to_patient'
      and status = 'available'
      and not clinician_hold
      and voided_at is null
    )
  );
create policy "documents: patient sends" on public.documents
  for insert to authenticated
  with check (
    uploaded_by = (select auth.uid())
    and direction = 'from_patient'
    and status = 'quarantine'
    and not clinician_hold
    and released_by is null
    and (patient_id is null or patient_id in (select private.my_patient_ids()))
    and split_part(storage_path, '/', 1) = 'uploads'
    and split_part(storage_path, '/', 2) = (select auth.uid())::text
  );
create policy "documents: staff read" on public.documents
  for select to authenticated using ((select private.is_staff()));
create policy "documents: staff add" on public.documents
  for insert to authenticated with check ((select private.is_staff()) and uploaded_by = (select auth.uid()));
create policy "documents: staff update" on public.documents
  for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create trigger documents_frozen before update on public.documents
  for each row execute function private.keep_columns(
    'storage_path', 'uploaded_by', 'direction', 'mime_type', 'size_bytes', 'created_at');
create trigger documents_audit after insert or update on public.documents
  for each row execute function private.audit();

-- ---------------------------------------------------------------- storage

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'patient-files', 'patient-files', false, 20971520,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/heif',
        'image/webp', 'image/tiff', 'application/dicom']
);

-- Patients upload only into uploads/<their user id>/.
create policy "patient-files: patients upload to own folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'patient-files'
    and (storage.foldername(name))[1] = 'uploads'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );

-- Reading a file needs the matching document row to be visible (or staff access).
create policy "patient-files: read through documents" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'patient-files'
    and (
      (select private.is_staff())
      or exists (select 1 from public.documents d where d.storage_path = objects.name)
    )
  );

create policy "patient-files: staff upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'patient-files' and (select private.is_staff()));

-- -------------------------------------------------------------- messages

create table public.message_threads (
  id              uuid primary key default gen_random_uuid(),
  patient_id      uuid not null references public.patients (id),
  subject         text not null check (char_length(subject) between 1 and 120),
  category        text not null default 'admin' check (category in ('clinical', 'admin')),
  status          text not null default 'open' check (status in ('open', 'closed')),
  created_by      uuid not null default auth.uid(),
  created_at      timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);
create index message_threads_patient on public.message_threads (patient_id, last_message_at desc);

create table public.messages (
  id                 uuid primary key default gen_random_uuid(),
  thread_id          uuid not null references public.message_threads (id),
  patient_id         uuid,                                   -- copied from the thread
  sender_id          uuid not null default auth.uid(),
  from_practice      boolean not null default false,
  body               text not null check (char_length(body) between 1 and 4000),
  read_by_patient_at timestamptz,
  read_by_staff_at   timestamptz,
  created_at         timestamptz not null default now()
);
create index messages_thread on public.messages (thread_id, created_at);

alter table public.message_threads enable row level security;
revoke all on public.message_threads from anon, authenticated;
grant select, insert, update on public.message_threads to authenticated;
create policy "threads: own" on public.message_threads
  for select to authenticated using (patient_id in (select private.my_patient_ids()));
create policy "threads: patient starts" on public.message_threads
  for insert to authenticated
  with check (
    patient_id in (select private.my_patient_ids())
    and created_by = (select auth.uid())
    and status = 'open'
  );
create policy "threads: staff read" on public.message_threads
  for select to authenticated using ((select private.is_staff()));
create policy "threads: staff start" on public.message_threads
  for insert to authenticated with check ((select private.is_staff()));
create policy "threads: staff update" on public.message_threads
  for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));
create trigger message_threads_audit after insert or update on public.message_threads
  for each row execute function private.audit();

alter table public.messages enable row level security;
revoke all on public.messages from anon, authenticated;
grant select, insert on public.messages to authenticated;
create policy "messages: own" on public.messages
  for select to authenticated using (patient_id in (select private.my_patient_ids()));
create policy "messages: patient writes in open thread" on public.messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and exists (
      select 1 from public.message_threads t
      where t.id = thread_id and t.status = 'open' and t.patient_id in (select private.my_patient_ids())
    )
  );
create policy "messages: staff read" on public.messages
  for select to authenticated using ((select private.is_staff()));
create policy "messages: staff write" on public.messages
  for insert to authenticated with check ((select private.is_staff()) and sender_id = (select auth.uid()));

create function private.prepare_message() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.sender_id := (select auth.uid());
  new.from_practice := private.is_staff();
  new.created_at := now();
  new.read_by_patient_at := null;
  new.read_by_staff_at := null;
  select t.patient_id into new.patient_id from public.message_threads t where t.id = new.thread_id;
  update public.message_threads set last_message_at = now() where id = new.thread_id;
  return new;
end;
$$;
create trigger messages_prepare before insert on public.messages
  for each row execute function private.prepare_message();
create trigger messages_audit after insert on public.messages
  for each row execute function private.audit();

-- Marks the other side's messages in a thread as read.
create function public.mark_thread_read(p_thread uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  thread_patient uuid;
begin
  select patient_id into thread_patient from public.message_threads where id = p_thread;
  if private.is_staff() then
    update public.messages set read_by_staff_at = now()
    where thread_id = p_thread and not from_practice and read_by_staff_at is null;
  elsif thread_patient in (select private.my_patient_ids()) then
    update public.messages set read_by_patient_at = now()
    where thread_id = p_thread and from_practice and read_by_patient_at is null;
  else
    raise exception 'Not allowed' using errcode = '42501';
  end if;
end;
$$;
revoke execute on function public.mark_thread_read(uuid) from public, anon;
grant execute on function public.mark_thread_read(uuid) to authenticated;

create or replace function private.adopt_unlinked(p_user uuid, p_patient uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.form_submissions set patient_id = p_patient where submitted_by = p_user and patient_id is null;
  update public.documents set patient_id = p_patient where uploaded_by = p_user and patient_id is null;
end;
$$;
