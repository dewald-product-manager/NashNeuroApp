-- Stronger signing of sick notes and prescriptions.
--
--   * Signing needs an authenticator code typed in the last ten minutes, not just
--     a session that passed MFA hours ago: an unattended tablet cannot sign.
--   * Every signature, attached signed PDF and cancellation leaves a line in
--     signing_events, which nobody can change: who, when, how, from where, and
--     the fingerprint of exactly what was signed.
--   * Naming an AES provider no longer makes a prescription "advanced electronic".
--     It only becomes that when the doctor attaches the PDF they signed with the
--     accredited provider. The database cannot check the certificate inside that
--     PDF: whoever receives it does, in their PDF reader. The doctor answers for it.
--   * The public check also returns a fingerprint, so a changed copy can be spotted.

-- --------------------------------------------------------------- settings

-- The accredited provider the practice has an account with. Accredited by SAAA
-- when this was written: https://saaa.gov.za (check before adding another).
alter table public.app_settings
  add constraint app_settings_aes_provider check (
    aes_provider in ('LAWtrust (Altron Security)', 'TrustFactory', 'Impression Signatures'));
grant update (aes_provider) on public.app_settings to authenticated;

-- ---------------------------------------------------------- a fresh second step

-- When the caller last typed an authenticator code in this session, or null.
create function private.second_step_at() returns timestamptz
language sql stable security definer set search_path = '' as $$
  select max(to_timestamp((m ->> 'timestamp')::double precision))
  from jsonb_array_elements(
    case when jsonb_typeof((select auth.jwt()) -> 'amr') = 'array' then (select auth.jwt()) -> 'amr' else '[]' end) m
  where jsonb_typeof(m) = 'object' and m ->> 'method' = 'totp'
$$;

create or replace function private.signer_for(p_practitioner uuid) returns public.practitioners
language plpgsql stable security definer set search_path = '' as $$
declare
  pr public.practitioners;
begin
  if not private.is_doctor() then
    raise exception 'Only the doctor can sign this' using errcode = '42501';
  end if;
  select * into pr from public.practitioners where id = p_practitioner;
  if not found or pr.profile_id is distinct from (select auth.uid()) then
    raise exception 'You can only sign as yourself' using errcode = '42501';
  end if;
  if not pr.active
     or coalesce(trim(pr.full_name), '') = '' or coalesce(trim(pr.surname), '') = ''
     or coalesce(trim(pr.initials), '') = '' or coalesce(trim(pr.qualifications), '') = ''
     or coalesce(trim(pr.hpcsa_number), '') = '' then
    raise exception 'Complete your name, qualifications and HPCSA number in Settings first' using errcode = '23514';
  end if;
  if coalesce((select s.require_staff_mfa from public.app_settings s), true)
     and coalesce(private.second_step_at(), '-infinity') < now() - interval '10 minutes' then
    raise exception 'Type a new code from your authenticator app to sign' using errcode = '28000';
  end if;
  return pr;
end;
$$;

-- ------------------------------------------------------- the signed PDF itself

alter table public.sick_notes
  add column signed_document_id uuid unique references public.documents (id),
  add column signed_file_sha256 text check (signed_file_sha256 ~ '^[0-9a-f]{64}$'),
  add column signature_provider text;
alter table public.prescriptions
  add column signed_document_id uuid unique references public.documents (id),
  add column signed_file_sha256 text check (signed_file_sha256 ~ '^[0-9a-f]{64}$'),
  add column signature_provider text;

-- An advanced electronic signature always has the signed file and its provider behind it.
-- Not valid: rows issued before this migration are left as they are.
alter table public.sick_notes add constraint sick_note_aes_has_file check (
  signature_level is distinct from 'advanced_electronic'
  or (signed_document_id is not null and signed_file_sha256 is not null and signature_provider is not null)) not valid;
alter table public.prescriptions add constraint prescription_aes_has_file check (
  signature_level is distinct from 'advanced_electronic'
  or (signed_document_id is not null and signed_file_sha256 is not null and signature_provider is not null)) not valid;

-- ---------------------------------------------------------- signing evidence

create table public.signing_events (
  id             bigint generated always as identity primary key,
  at             timestamptz not null default now(),
  action         text not null check (action in ('issued', 'signed_pdf_attached', 'cancelled')),
  kind           text not null check (kind in ('sick_note', 'prescription')),
  document_id    uuid not null,
  serial         text not null,
  patient_id     uuid not null references public.patients (id),
  signature_level text,
  provider       text,
  content_sha256 text,
  file_sha256    text,
  signer         uuid,
  signer_name    text,
  hpcsa_number   text,
  second_step_at timestamptz,
  session_id     text,
  ip             text,
  user_agent     text
);
create index signing_events_document on public.signing_events (document_id, at);
alter table public.signing_events enable row level security;
revoke all on public.signing_events from anon, authenticated, service_role;
grant select on public.signing_events to authenticated, service_role;
create policy "signing: staff read" on public.signing_events
  for select to authenticated using ((select private.is_staff()));

create function private.refuse_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'The signing record cannot be changed' using errcode = '42501';
end;
$$;
create trigger signing_events_frozen before update or delete or truncate on public.signing_events
  for each statement execute function private.refuse_change();

-- Written by a trigger, so no way of signing can leave it out.
create function private.record_signing() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  act     text;
  headers jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
begin
  if new.status = 'void' and old.status <> 'void' then
    act := 'cancelled';
  elsif new.signed_document_id is distinct from old.signed_document_id then
    act := 'signed_pdf_attached';
  elsif old.status = 'draft' and new.status <> 'draft' then
    act := 'issued';
  else
    return null;
  end if;
  insert into public.signing_events (
    action, kind, document_id, serial, patient_id, signature_level, provider, content_sha256, file_sha256,
    signer, signer_name, hpcsa_number, second_step_at, session_id, ip, user_agent)
  values (
    act, case tg_table_name when 'sick_notes' then 'sick_note' else 'prescription' end,
    new.id, new.serial, new.patient_id, new.signature_level, new.signature_provider, new.content_sha256, new.signed_file_sha256,
    (select auth.uid()),
    (select p.full_name from public.practitioners p where p.profile_id = (select auth.uid()) limit 1),
    (select p.hpcsa_number from public.practitioners p where p.profile_id = (select auth.uid()) limit 1),
    private.second_step_at(), (select auth.jwt()) ->> 'session_id',
    left(split_part(headers ->> 'x-forwarded-for', ',', 1), 64), left(headers ->> 'user-agent', 200));
  return null;
end;
$$;
create trigger sick_notes_signing after update on public.sick_notes
  for each row execute function private.record_signing();
create trigger prescriptions_signing after update on public.prescriptions
  for each row execute function private.record_signing();

-- ---------------------------------------------------------- issuing and attaching

create or replace function public.issue_prescription(p_id uuid) returns public.prescriptions
language plpgsql security definer set search_path = '' as $$
declare
  rx         public.prescriptions;
  pr         public.practitioners;
  pt         public.patients;
  items      jsonb;
  snap       jsonb;
begin
  select * into rx from public.prescriptions where id = p_id for update;
  if not found then
    raise exception 'Prescription not found';
  end if;
  pr := private.signer_for(rx.practitioner_id);
  if rx.status <> 'draft' then
    raise exception 'Only a draft can be issued' using errcode = '23514';
  end if;

  select * into pt from public.patients where id = rx.patient_id;
  -- Regulation 33: the patient's name, address, ID number, age and sex.
  if coalesce(trim(pt.address), '') = '' or coalesce(trim(pt.id_number), '') = ''
     or pt.date_of_birth is null or pt.sex is null then
    raise exception 'Add the patient''s address, ID number, date of birth and sex to the patient file first'
      using errcode = '23514';
  end if;

  if not exists (select 1 from public.prescription_items where prescription_id = p_id) then
    raise exception 'Add at least one medicine' using errcode = '23514';
  end if;
  if exists (select 1 from public.prescription_items
             where prescription_id = p_id and schedule = 6 and coalesce(trim(quantity_words), '') = '') then
    raise exception 'Schedule 6 quantities must also be written in words' using errcode = '23514';
  end if;
  -- Medicines Act s22A(6)(i).
  if exists (select 1 from public.prescription_items where prescription_id = p_id and schedule = 6 and repeats > 0) then
    raise exception 'A Schedule 6 medicine cannot be repeated: write a new prescription each time' using errcode = '23514';
  end if;

  select jsonb_agg(jsonb_build_object(
           'medicine', i.medicine, 'strength', i.strength, 'dosage_form', i.dosage_form,
           'quantity', i.quantity, 'quantity_words', i.quantity_words, 'directions', i.directions,
           'schedule', i.schedule, 'repeats', i.repeats) order by i.position, i.medicine)
  into items
  from public.prescription_items i where i.prescription_id = p_id;

  snap := private.practice_block(pr) || jsonb_build_object(
    'kind', 'prescription',
    'serial', rx.serial,
    'patient', jsonb_build_object(
      'name', concat_ws(' ', pt.title, pt.first_names, pt.surname),
      'id_number', pt.id_number,
      'address', pt.address,
      'age', extract(year from age(current_date, pt.date_of_birth))::int,
      'sex', pt.sex),
    'diagnosis', case when rx.diagnosis_disclosed then rx.diagnosis end,
    'notes', rx.notes,
    'items', items,
    'issued_at', now());

  -- Always waits for a signature: by hand, or with an attached PDF signed with an AES.
  update public.prescriptions set
    status = 'print_to_sign', signature_level = 'handwritten',
    issued_at = now(), snapshot = snap, signed_by = (select auth.uid()),
    content_sha256 = encode(sha256(convert_to(snap::text, 'UTF8')), 'hex')
  where id = p_id
  returning * into rx;
  return rx;
end;
$$;

-- The doctor signed the PDF with the accredited provider and uploaded the result
-- (on hold). This ties it to the document, marks it signed and shows it to the patient.
create function public.attach_signed_pdf(p_kind text, p_id uuid, p_document uuid, p_sha256 text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  the_provider   text := (select s.aes_provider from public.app_settings s);
  the_patient    uuid;
  practitioner   uuid;
  the_status     text;
  the_snapshot   jsonb;
  doc            public.documents;
begin
  if p_kind = 'sick_note' then
    select patient_id, practitioner_id, status, snapshot into the_patient, practitioner, the_status, the_snapshot
    from public.sick_notes where id = p_id for update;
  elsif p_kind = 'prescription' then
    select patient_id, practitioner_id, status, snapshot into the_patient, practitioner, the_status, the_snapshot
    from public.prescriptions where id = p_id for update;
  else
    raise exception 'Unknown document type';
  end if;
  if the_patient is null then
    raise exception 'Document not found';
  end if;
  perform private.signer_for(practitioner);
  if the_provider is null then
    raise exception 'Choose the practice''s signature provider in Settings first' using errcode = '23514';
  end if;
  if the_status <> 'print_to_sign' then
    raise exception 'Only a document waiting for a signature can have a signed PDF added' using errcode = '23514';
  end if;
  if p_kind = 'prescription' and exists (
       select 1 from jsonb_array_elements(the_snapshot -> 'items') i where (i ->> 'schedule')::int >= 5) then
    raise exception 'Schedule 5 and higher must be signed by hand (HPCSA Rule 17(2))' using errcode = '23514';
  end if;

  select * into doc from public.documents where id = p_document for update;
  if not found or doc.patient_id is distinct from the_patient or doc.uploaded_by is distinct from (select auth.uid())
     or doc.direction <> 'to_patient' or doc.category <> p_kind or doc.mime_type <> 'application/pdf'
     or not doc.clinician_hold or doc.voided_at is not null then
    raise exception 'That file does not belong to this document' using errcode = '23514';
  end if;

  if p_kind = 'sick_note' then
    update public.sick_notes set status = 'signed', signature_level = 'advanced_electronic',
      signed_document_id = p_document, signed_file_sha256 = lower(p_sha256), signature_provider = the_provider
    where id = p_id;
  else
    update public.prescriptions set status = 'signed', signature_level = 'advanced_electronic',
      signed_document_id = p_document, signed_file_sha256 = lower(p_sha256), signature_provider = the_provider
    where id = p_id;
  end if;
  update public.documents set clinician_hold = false, status = 'available',
    released_by = (select auth.uid()), released_at = now()
  where id = p_document;
end;
$$;
revoke execute on function public.attach_signed_pdf(text, uuid, uuid, text) from public, anon;
grant execute on function public.attach_signed_pdf(text, uuid, uuid, text) to authenticated;

-- A cancelled document takes its signed PDF out of the patient's reach too.
create function private.void_signed_file() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'void' and old.status <> 'void' and new.signed_document_id is not null then
    update public.documents set voided_at = now(), void_reason = new.void_reason where id = new.signed_document_id;
  end if;
  return null;
end;
$$;
create trigger sick_notes_void_file after update on public.sick_notes
  for each row execute function private.void_signed_file();
create trigger prescriptions_void_file after update on public.prescriptions
  for each row execute function private.void_signed_file();

-- The "collect the original" reminder becomes "it is in the app" once a signed PDF is attached.
create or replace function private.remind_issued() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status in ('signed', 'print_to_sign') and old.status = 'draft' then
    perform private.add_reminder(
      new.patient_id, 'document',
      case when tg_table_name = 'sick_notes' then 'Your sick note is ready' else 'Your prescription is ready' end,
      case when new.status = 'print_to_sign' then 'Collect the signed original at the practice.' end,
      now(), '/records', new.id);
  elsif new.status = 'signed' and old.status = 'print_to_sign' then
    perform private.add_reminder(
      new.patient_id, 'document',
      case when tg_table_name = 'sick_notes' then 'Your signed sick note is in the app' else 'Your signed prescription is in the app' end,
      null, now(), '/records', new.id);
  end if;
  return null;
end;
$$;

-- ------------------------------------------------------------ public check

-- Adds how it was signed, and fingerprints: the first 16 characters printed on the
-- document, and that of the signed PDF (so the check page can compare a file).
drop function public.verify_document(text);
create function public.verify_document(p_serial text)
returns table (
  kind text, serial text, status text, issued_at timestamptz,
  practitioner text, hpcsa_number text, patient_initials text,
  valid_from date, valid_to date, item_count integer,
  signature_level text, signature_provider text, fingerprint text, file_sha256 text
)
language sql stable security definer set search_path = '' as $$
  select 'sick_note', n.serial, n.status, n.issued_at,
         n.snapshot #>> '{practitioner,name}', n.snapshot #>> '{practitioner,hpcsa_number}',
         upper(left(coalesce(p.first_names, ''), 1) || left(p.surname, 1)),
         n.from_date, n.to_date, null::integer,
         n.signature_level, n.signature_provider, left(n.content_sha256, 16), n.signed_file_sha256
  from public.sick_notes n join public.patients p on p.id = n.patient_id
  where n.serial = upper(trim(p_serial)) and n.status in ('signed', 'print_to_sign', 'void')
  union all
  select 'prescription', r.serial, r.status, r.issued_at,
         r.snapshot #>> '{practitioner,name}', r.snapshot #>> '{practitioner,hpcsa_number}',
         upper(left(coalesce(p.first_names, ''), 1) || left(p.surname, 1)),
         null, null, jsonb_array_length(r.snapshot -> 'items'),
         r.signature_level, r.signature_provider, left(r.content_sha256, 16), r.signed_file_sha256
  from public.prescriptions r join public.patients p on p.id = r.patient_id
  where r.serial = upper(trim(p_serial)) and r.status in ('signed', 'print_to_sign', 'void')
$$;
revoke execute on function public.verify_document(text) from public;
grant execute on function public.verify_document(text) to anon, authenticated;
