-- Referring doctors and the feedback owed to them.
--
-- A referral sent on the website arrives through the website-referral function (service role), which calls
-- record_website_referral. The doctor joins the list, or is found on it by email address, and the referral waits
-- until someone at the practice marks the feedback as sent.
--
-- Anyone can type anything into a website form, so what it says never overwrites what the practice already holds:
-- it only fills in blanks. Linking a referral to a patient file is done by hand.

create table public.referring_doctors (
  id              uuid primary key default gen_random_uuid(),
  full_name       text not null check (char_length(full_name) between 1 and 120),
  email           text check (char_length(email) <= 254 and email = lower(email)),
  phone           text check (char_length(phone) <= 40),
  practice_number text check (char_length(practice_number) <= 40),
  hpcsa_number    text check (char_length(hpcsa_number) <= 40),
  notes           text check (char_length(notes) <= 1000),
  source          text not null default 'practice' check (source in ('practice', 'website')),
  active          boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create unique index referring_doctors_email on public.referring_doctors (email);

create table public.doctor_referrals (
  id                  uuid primary key default gen_random_uuid(),
  reference           text not null unique check (reference ~ '^NNS-[A-Z0-9]{4,20}$'),
  referring_doctor_id uuid not null references public.referring_doctors (id),
  patient_id          uuid references public.patients (id),
  patient_name        text not null check (char_length(patient_name) between 1 and 120),
  urgency             text check (urgency in ('Routine', 'Soon', 'Urgent')),
  received_at         timestamptz not null,
  feedback_status     text not null default 'waiting' check (feedback_status in ('waiting', 'sent', 'not_needed')),
  feedback_at         timestamptz,
  feedback_by         uuid references public.profiles (id),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index doctor_referrals_doctor on public.doctor_referrals (referring_doctor_id, received_at desc);
create index doctor_referrals_waiting on public.doctor_referrals (received_at) where feedback_status = 'waiting';

alter table public.referring_doctors enable row level security;
alter table public.doctor_referrals enable row level security;
revoke all on public.referring_doctors from anon, authenticated;
revoke all on public.doctor_referrals from anon, authenticated;

grant select on public.referring_doctors to authenticated;
grant insert (full_name, email, phone, practice_number, hpcsa_number, notes) on public.referring_doctors to authenticated;
grant update (full_name, email, phone, practice_number, hpcsa_number, notes, active) on public.referring_doctors to authenticated;
create policy "referring_doctors: staff read" on public.referring_doctors
  for select to authenticated using ((select private.is_staff()));
create policy "referring_doctors: staff add" on public.referring_doctors
  for insert to authenticated with check ((select private.is_staff()));
create policy "referring_doctors: staff update" on public.referring_doctors
  for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

grant select on public.doctor_referrals to authenticated;
grant update (patient_id, feedback_status) on public.doctor_referrals to authenticated;
create policy "doctor_referrals: staff read" on public.doctor_referrals
  for select to authenticated using ((select private.is_staff()));
create policy "doctor_referrals: staff update" on public.doctor_referrals
  for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create trigger referring_doctors_touch before update on public.referring_doctors
  for each row execute function private.touch_updated_at();
create trigger doctor_referrals_touch before update on public.doctor_referrals
  for each row execute function private.touch_updated_at();

-- Who marked the feedback, and when, comes from the session and never from the app.
create function private.stamp_feedback() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.feedback_status is distinct from old.feedback_status then
    new.feedback_at := case when new.feedback_status = 'waiting' then null else now() end;
    new.feedback_by := case when new.feedback_status = 'waiting' then null else (select auth.uid()) end;
  end if;
  return new;
end;
$$;
create trigger doctor_referrals_feedback before update on public.doctor_referrals
  for each row execute function private.stamp_feedback();

-- Called only by the website-referral function, after it has checked the signature. True when the referral is new.
create function public.record_website_referral(
  p_reference text, p_received_at timestamptz, p_patient_name text, p_urgency text,
  p_doctor_name text, p_doctor_email text, p_doctor_phone text, p_practice_number text, p_hpcsa_number text
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  doctor uuid;
  added  integer;
begin
  if exists (select 1 from public.doctor_referrals r where r.reference = p_reference) then
    return false;
  end if;
  insert into public.referring_doctors as d (full_name, email, phone, practice_number, hpcsa_number, source)
  values (left(btrim(p_doctor_name), 120), lower(btrim(p_doctor_email)), nullif(btrim(p_doctor_phone), ''),
          nullif(btrim(p_practice_number), ''), nullif(btrim(p_hpcsa_number), ''), 'website')
  on conflict (email) do update set
    phone           = coalesce(d.phone, excluded.phone),
    practice_number = coalesce(d.practice_number, excluded.practice_number),
    hpcsa_number    = coalesce(d.hpcsa_number, excluded.hpcsa_number)
  returning d.id into doctor;

  insert into public.doctor_referrals (reference, referring_doctor_id, patient_name, urgency, received_at)
  values (p_reference, doctor, left(btrim(p_patient_name), 120),
          case when p_urgency in ('Routine', 'Soon', 'Urgent') then p_urgency end, p_received_at)
  on conflict (reference) do nothing;
  get diagnostics added = row_count;
  return added = 1;
end;
$$;
revoke execute on function public.record_website_referral(text, timestamptz, text, text, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.record_website_referral(text, timestamptz, text, text, text, text, text, text, text)
  to service_role;
