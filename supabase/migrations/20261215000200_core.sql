-- Core: settings, the practice and its practitioners, the patient file,
-- account linking, proxies, consent, POPIA requests and the audit log.
--
-- Access rules, used by every later migration:
--   * Staff (reception, doctor, admin) see every patient, but only in a
--     session that passed MFA (aal2) while app_settings.require_staff_mfa is on.
--   * A patient sees only rows for the patient files their account is linked
--     to (private.my_patient_ids): their own, plus any they are a verified
--     proxy for.
--   * Nothing clinical is ever deleted (HPCSA Booklet 9): no DELETE grants.
--   * Every change to the patient file is written to the append-only audit log.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------- settings

create table public.app_settings (
  id                boolean primary key default true constraint app_settings_single_row check (id),
  require_staff_mfa boolean not null default true,
  min_app_version   text not null default '0.0.0' check (min_app_version ~ '^\d+\.\d+\.\d+$'),
  download_url      text,
  updated_at        timestamptz not null default now()
);
insert into public.app_settings (id) values (true);

alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon, authenticated;
grant select on public.app_settings to anon, authenticated;
grant update (require_staff_mfa, min_app_version, download_url) on public.app_settings to authenticated;

-- Everyone may read the settings: the app checks the minimum version before sign-in.
create policy "app_settings: anyone reads" on public.app_settings
  for select to anon, authenticated using (true);

-- --------------------------------------------------------------- helpers

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Refuses an UPDATE that changes any of the columns named in the trigger's arguments.
create function private.keep_columns() returns trigger
language plpgsql set search_path = '' as $$
declare
  col text;
begin
  foreach col in array tg_argv loop
    if (to_jsonb(new) -> col) is distinct from (to_jsonb(old) -> col) then
      raise exception 'The % of this record cannot be changed', col using errcode = '42501';
    end if;
  end loop;
  return new;
end;
$$;

create function private.caller_role() returns public.app_role
language sql stable security definer set search_path = '' as $$
  select p.role from public.profiles p where p.id = (select auth.uid())
$$;

-- Staff data needs a second factor, unless the practice has switched that off (development only).
create function private.mfa_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.jwt()) ->> 'aal', 'aal1') = 'aal2'
      or not coalesce((select s.require_staff_mfa from public.app_settings s), true)
$$;

create function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.caller_role() in ('staff', 'doctor', 'admin'), false) and private.mfa_ok()
$$;

create function private.is_doctor() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.caller_role() = 'doctor', false) and private.mfa_ok()
$$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.caller_role() = 'admin', false) and private.mfa_ok()
$$;

-- A short reference a patient and the practice can both read out, e.g. SN-7F3K9Q2M4X.
create function private.new_reference(prefix text) returns text
language sql volatile set search_path = '' as $$
  select prefix || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
$$;

grant execute on all functions in schema private to authenticated;

create policy "app_settings: admin updates" on public.app_settings
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

-- --------------------------------------------------------------- profiles

-- Staff need names for patients and colleagues; only an admin changes roles.
create policy "profiles: staff read all" on public.profiles
  for select to authenticated using ((select private.is_staff()));

grant update (role, full_name) on public.profiles to authenticated;
create policy "profiles: admin updates" on public.profiles
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();

-- -------------------------------------------------- practice and doctors

create table public.practice (
  id              boolean primary key default true constraint practice_single_row check (id),
  name            text not null default 'Dr Nash Munthree',
  practice_number text,
  address         text,
  phone           text,
  email           text,
  timezone        text not null default 'Africa/Johannesburg',
  updated_at      timestamptz not null default now()
);
insert into public.practice (id, address)
values (true, 'Johannesburg Surgical Hospital, 219 Beyers Naudé Drive, Randburg');

alter table public.practice enable row level security;
revoke all on public.practice from anon, authenticated;
grant select, update on public.practice to authenticated;
create policy "practice: signed-in read" on public.practice for select to authenticated using (true);
create policy "practice: admin updates" on public.practice
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create trigger practice_touch before update on public.practice
  for each row execute function private.touch_updated_at();

-- The details HPCSA Ethical Rule 16 and Regulation 33 require on sick notes and prescriptions.
create table public.practitioners (
  id              uuid primary key default gen_random_uuid(),
  profile_id      uuid unique references public.profiles (id),
  full_name       text not null,
  initials        text not null,
  surname         text not null,
  qualifications  text not null,
  hpcsa_number    text not null,
  practice_number text,
  active          boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

alter table public.practitioners enable row level security;
revoke all on public.practitioners from anon, authenticated;
grant select, insert, update on public.practitioners to authenticated;
create policy "practitioners: signed-in read" on public.practitioners for select to authenticated using (true);
create policy "practitioners: admin adds" on public.practitioners
  for insert to authenticated with check ((select private.is_admin()));
create policy "practitioners: admin updates" on public.practitioners
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create trigger practitioners_touch before update on public.practitioners
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------- patient file

create table public.patients (
  id                       uuid primary key default gen_random_uuid(),
  user_id                  uuid unique references auth.users (id) on delete set null,
  title                    text,
  first_names              text,
  surname                  text not null check (char_length(surname) between 1 and 100),
  id_number                text,          -- SA ID or passport number
  date_of_birth            date,
  sex                      text check (sex in ('female', 'male', 'other')),
  email                    text,
  mobile                   text,
  address                  text,
  medical_aid_scheme       text,
  medical_aid_number       text,
  medical_aid_plan         text,
  dependant_code           text,
  main_member              text,
  next_of_kin_name         text,
  next_of_kin_relationship text,
  next_of_kin_phone        text,
  referring_doctor         text,
  goodx_reference          text,          -- the GoodX account, for filing by hand until integration
  created_by               uuid default auth.uid(),
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);

-- A proxy: a parent for a child under 12, or for a teenager who has authorised it (HPCSA Booklet 9).
create table public.patient_proxies (
  id                     uuid primary key default gen_random_uuid(),
  patient_id             uuid not null references public.patients (id),
  proxy_user_id          uuid not null references auth.users (id) on delete cascade,
  relationship           text not null,
  authorised_by_patient  boolean not null default false,
  verified_by            uuid references public.profiles (id) default auth.uid(),
  starts_at              timestamptz not null default now(),
  ends_at                timestamptz,   -- at the latest the patient's 18th birthday
  created_at             timestamptz not null default now(),
  unique (patient_id, proxy_user_id)
);

-- The patient files the signed-in person may see.
create function private.my_patient_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select p.id from public.patients p where p.user_id = (select auth.uid())
  union
  select x.patient_id from public.patient_proxies x
  where x.proxy_user_id = (select auth.uid())
    and x.starts_at <= now()
    and (x.ends_at is null or x.ends_at > now())
$$;
grant execute on function private.my_patient_ids() to authenticated;

alter table public.patients enable row level security;
revoke all on public.patients from anon, authenticated;
grant select, insert, update on public.patients to authenticated;
create policy "patients: own file" on public.patients
  for select to authenticated using (id in (select private.my_patient_ids()));
create policy "patients: staff read" on public.patients
  for select to authenticated using ((select private.is_staff()));
create policy "patients: staff add" on public.patients
  for insert to authenticated with check ((select private.is_staff()));
create policy "patients: staff update" on public.patients
  for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));
create trigger patients_touch before update on public.patients
  for each row execute function private.touch_updated_at();

alter table public.patient_proxies enable row level security;
revoke all on public.patient_proxies from anon, authenticated;
grant select, insert, update on public.patient_proxies to authenticated;
create policy "proxies: own" on public.patient_proxies
  for select to authenticated using (proxy_user_id = (select auth.uid()));
create policy "proxies: staff read" on public.patient_proxies
  for select to authenticated using ((select private.is_staff()));
create policy "proxies: staff add" on public.patient_proxies
  for insert to authenticated with check ((select private.is_staff()));
create policy "proxies: staff update" on public.patient_proxies
  for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

-- A patient corrects their own contact and medical-aid details; everything else goes through staff.
create function public.update_my_details(p_patient uuid, p_details jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_patient not in (select private.my_patient_ids()) then
    raise exception 'Not your patient file' using errcode = '42501';
  end if;
  update public.patients set
    email                    = coalesce(p_details ->> 'email', email),
    mobile                   = coalesce(p_details ->> 'mobile', mobile),
    address                  = coalesce(p_details ->> 'address', address),
    medical_aid_scheme       = coalesce(p_details ->> 'medical_aid_scheme', medical_aid_scheme),
    medical_aid_number       = coalesce(p_details ->> 'medical_aid_number', medical_aid_number),
    medical_aid_plan         = coalesce(p_details ->> 'medical_aid_plan', medical_aid_plan),
    dependant_code           = coalesce(p_details ->> 'dependant_code', dependant_code),
    main_member              = coalesce(p_details ->> 'main_member', main_member),
    next_of_kin_name         = coalesce(p_details ->> 'next_of_kin_name', next_of_kin_name),
    next_of_kin_relationship = coalesce(p_details ->> 'next_of_kin_relationship', next_of_kin_relationship),
    next_of_kin_phone        = coalesce(p_details ->> 'next_of_kin_phone', next_of_kin_phone)
  where id = p_patient;
end;
$$;

-- --------------------------------------------------------- account linking

-- A new account sees nothing clinical until staff match it to the right patient file.
create table public.account_link_requests (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  first_names   text not null check (char_length(first_names) between 1 and 100),
  surname       text not null check (char_length(surname) between 1 and 100),
  id_number     text check (char_length(id_number) <= 20),
  date_of_birth date,
  mobile        text check (char_length(mobile) <= 20),
  status        text not null default 'pending' check (status in ('pending', 'linked', 'rejected')),
  patient_id    uuid references public.patients (id),
  handled_by    uuid references public.profiles (id),
  handled_at    timestamptz,
  note          text,
  created_at    timestamptz not null default now()
);
create unique index account_link_requests_one_pending on public.account_link_requests (user_id) where status = 'pending';

alter table public.account_link_requests enable row level security;
revoke all on public.account_link_requests from anon, authenticated;
grant select, insert, update on public.account_link_requests to authenticated;
create policy "link requests: own read" on public.account_link_requests
  for select to authenticated using (user_id = (select auth.uid()));
create policy "link requests: own add" on public.account_link_requests
  for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'pending' and patient_id is null and handled_by is null);
create policy "link requests: staff read" on public.account_link_requests
  for select to authenticated using ((select private.is_staff()));
create policy "link requests: staff update" on public.account_link_requests
  for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

-- ------------------------------------------------------------ consent

create table public.consents (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('privacy_notice', 'telehealth', 'electronic_signature', 'practice_news')),
  version    text not null check (char_length(version) <= 20),
  granted    boolean not null,
  created_at timestamptz not null default now()
);

alter table public.consents enable row level security;
revoke all on public.consents from anon, authenticated;
grant select, insert on public.consents to authenticated;
create policy "consents: own read" on public.consents
  for select to authenticated using (user_id = (select auth.uid()));
create policy "consents: own add" on public.consents
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "consents: staff read" on public.consents
  for select to authenticated using ((select private.is_staff()));

-- ----------------------------------------------------- POPIA requests

create table public.data_requests (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  patient_id  uuid references public.patients (id),
  kind        text not null check (kind in ('access', 'correction', 'deletion', 'objection')),
  details     text check (char_length(details) <= 2000),
  status      text not null default 'open' check (status in ('open', 'in_progress', 'done', 'refused')),
  due_at      timestamptz not null default now() + interval '30 days',
  response    text,
  handled_by  uuid references public.profiles (id),
  resolved_at timestamptz,
  created_at  timestamptz not null default now()
);

alter table public.data_requests enable row level security;
revoke all on public.data_requests from anon, authenticated;
grant select, insert, update on public.data_requests to authenticated;
create policy "data requests: own read" on public.data_requests
  for select to authenticated using (user_id = (select auth.uid()));
create policy "data requests: own add" on public.data_requests
  for insert to authenticated
  with check (
    user_id = (select auth.uid()) and status = 'open' and handled_by is null
    and (patient_id is null or patient_id in (select private.my_patient_ids()))
  );
create policy "data requests: staff read" on public.data_requests
  for select to authenticated using ((select private.is_staff()));
create policy "data requests: staff update" on public.data_requests
  for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

-- ------------------------------------------------------------ audit log

create table public.audit_log (
  id              bigint generated always as identity primary key,
  at              timestamptz not null default now(),
  actor           uuid,
  action          text not null check (action in ('insert', 'update', 'delete', 'view')),
  table_name      text not null,
  row_id          text,
  patient_id      uuid,
  changed_columns text[]          -- names only: the audit log never copies health data
);
create index audit_log_patient on public.audit_log (patient_id, at desc);

alter table public.audit_log enable row level security;
revoke all on public.audit_log from anon, authenticated;
grant select on public.audit_log to authenticated;
-- Patients see who touched their file (POPIA s23); the admin sees everything.
create policy "audit: own file" on public.audit_log
  for select to authenticated using (patient_id in (select private.my_patient_ids()));
create policy "audit: admin reads" on public.audit_log
  for select to authenticated using ((select private.is_admin()));

create function private.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  rec     jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  changed text[];
begin
  if tg_op = 'UPDATE' then
    select array_agg(n.key order by n.key) into changed
    from jsonb_each(to_jsonb(new)) n
    where n.key <> 'updated_at' and n.value is distinct from (to_jsonb(old) -> n.key);
  end if;
  insert into public.audit_log (actor, action, table_name, row_id, patient_id, changed_columns)
  values (
    (select auth.uid()),
    lower(tg_op),
    tg_table_name,
    rec ->> 'id',
    case when tg_table_name = 'patients' then (rec ->> 'id')::uuid else (rec ->> 'patient_id')::uuid end,
    changed
  );
  return null;
end;
$$;

create trigger patients_audit after insert or update or delete on public.patients
  for each row execute function private.audit();
create trigger proxies_audit after insert or update or delete on public.patient_proxies
  for each row execute function private.audit();

-- Staff record that they opened a patient's file or document.
create function public.log_patient_view(p_patient uuid, p_what text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_staff() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  insert into public.audit_log (actor, action, table_name, patient_id)
  values ((select auth.uid()), 'view', left(coalesce(p_what, 'patient file'), 60), p_patient);
end;
$$;

-- Staff link an account to a patient file, creating the file from the request if none is given.
-- Anything the person sent before being linked joins the file.
create function public.link_account(p_request uuid, p_patient uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  req     public.account_link_requests;
  patient uuid := p_patient;
begin
  if not private.is_staff() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select * into req from public.account_link_requests where id = p_request for update;
  if not found or req.status <> 'pending' then
    raise exception 'This request is not waiting to be linked';
  end if;

  if patient is null then
    insert into public.patients (first_names, surname, id_number, date_of_birth, mobile)
    values (req.first_names, req.surname, req.id_number, req.date_of_birth, req.mobile)
    returning id into patient;
  end if;

  update public.patients set user_id = req.user_id
  where id = patient and (user_id is null or user_id = req.user_id);
  if not found then
    raise exception 'That patient file is already linked to another account';
  end if;

  update public.account_link_requests
  set status = 'linked', patient_id = patient, handled_by = (select auth.uid()), handled_at = now()
  where id = p_request;

  perform private.adopt_unlinked(req.user_id, patient);
  return patient;
end;
$$;

-- Filled in by later migrations as tables that hold pre-link items appear.
create function private.adopt_unlinked(p_user uuid, p_patient uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  null;
end;
$$;

revoke execute on function public.update_my_details(uuid, jsonb) from public, anon;
revoke execute on function public.log_patient_view(uuid, text) from public, anon;
revoke execute on function public.link_account(uuid, uuid) from public, anon;
grant execute on function public.update_my_details(uuid, jsonb) to authenticated;
grant execute on function public.log_patient_view(uuid, text) to authenticated;
grant execute on function public.link_account(uuid, uuid) to authenticated;
