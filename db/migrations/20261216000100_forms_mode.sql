-- Forms mode: an iPad that patients may hold.
--
-- A staff member locks an iPad to a few forms. From then on the iPad has no staff session: the server deletes it and
-- gives the iPad a token that stands for the iPad, not for a person. Requests with that token run as the role
-- forms_device, which has no right to any table. It can do two things, through the two functions below: read the
-- questions of the forms chosen for it, and send one in. It can never read back an answer, also not its own.

do $$
begin
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'forms_device') then
    create role forms_device nologin noinherit;
  end if;
end;
$$;
grant forms_device to nns_api;
grant usage on schema public to forms_device;

-- --------------------------------------------------------------- the iPads

create table public.forms_devices (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(trim(name)) between 1 and 60),
  form_slugs text[] not null check (cardinality(form_slugs) between 1 and 30),
  locked_by  uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  seen_at    timestamptz not null default now(),
  ended_at   timestamptz               -- unlocked, or stopped from another device
);
create index forms_devices_open on public.forms_devices (created_at) where ended_at is null;

alter table public.forms_devices enable row level security;
revoke all on public.forms_devices from public, anon, authenticated;
grant select, update (ended_at) on public.forms_devices to authenticated;
create policy "forms devices: staff read" on public.forms_devices
  for select to authenticated using ((select private.is_staff()));
create policy "forms devices: staff stop" on public.forms_devices
  for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));
grant select, insert, update (seen_at, ended_at) on public.forms_devices to auth_service;
create policy "forms devices: the sign-in service" on public.forms_devices
  to auth_service using (true) with check (true);

-- Only the hash of the token, and only where the sign-in service can read it.
create table auth.forms_tokens (
  device_id  uuid primary key references public.forms_devices (id) on delete cascade,
  token_hash text not null unique
);
alter table auth.forms_tokens enable row level security;
revoke all on auth.forms_tokens from public;
grant select, insert, delete on auth.forms_tokens to auth_service;
create policy "auth: the sign-in service" on auth.forms_tokens to auth_service using (true) with check (true);

-- Stopping is for good, at the server's own time.
create function private.end_forms_device() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.ended_at := coalesce(old.ended_at, now());
  return new;
end;
$$;
create trigger forms_devices_end before update of ended_at on public.forms_devices
  for each row execute function private.end_forms_device();
create trigger forms_devices_audit after insert or update of ended_at on public.forms_devices
  for each row execute function private.audit();

-- Whether staff need their authenticator app to take an iPad out of forms mode.
grant select (require_staff_mfa) on public.app_settings to auth_service;
create policy "app_settings: the sign-in service" on public.app_settings for select to auth_service using (true);

-- ------------------------------------------------------- what such a form holds

-- Who filled it in is what they typed themselves. Staff put the form in the right file afterwards.
alter table public.form_submissions
  alter column submitted_by drop not null,
  add column device_id         uuid references public.forms_devices (id),
  add column device_attempt    uuid unique,
  add column given_first_names text check (char_length(given_first_names) <= 100),
  add column given_surname     text check (char_length(given_surname) <= 100),
  add column given_birth_date  date,
  add constraint form_submissions_sender check (
    (submitted_by is not null and device_id is null)
    or (submitted_by is null and device_id is not null and device_attempt is not null and given_first_names is not null
        and given_surname is not null and given_birth_date is not null));

drop trigger form_submissions_frozen on public.form_submissions;
create trigger form_submissions_frozen before update on public.form_submissions
  for each row execute function private.keep_columns(
    'reference', 'template_id', 'submitted_by', 'answers', 'signed_name', 'signed_at',
    'signature_method', 'content_sha256', 'score', 'created_at',
    'device_id', 'device_attempt', 'given_first_names', 'given_surname', 'given_birth_date');

-- As before, plus forms from an iPad in forms mode. Which iPad comes from the server, never from the request.
create or replace function private.prepare_submission() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  tpl public.form_templates;
  field text;
  total numeric := 0;
begin
  select * into tpl from public.form_templates where id = new.template_id;
  if not found or not tpl.active then
    raise exception 'This form is no longer in use' using errcode = '23514';
  end if;

  new.reference    := private.new_reference('NNS');
  new.submitted_by := (select auth.uid());
  new.device_id    := nullif(auth.jwt() ->> 'forms_device', '')::uuid;
  new.status       := 'submitted';
  new.reviewed_by  := null;
  new.reviewed_at  := null;
  new.filed_at     := null;
  new.created_at   := now();

  if new.device_id is not null then
    new.patient_id := null;
  else
    new.device_attempt    := null;
    new.given_first_names := null;
    new.given_surname     := null;
    new.given_birth_date  := null;
    if new.patient_id is null then
      select p.id into new.patient_id from public.patients p where p.user_id = (select auth.uid());
    end if;
  end if;

  if jsonb_path_exists(tpl.schema, '$.sections[*].fields[*] ? (@.type == "signature")') then
    if coalesce(trim(new.signed_name), '') = '' then
      raise exception 'This form must be signed' using errcode = '23514';
    end if;
    new.signed_at := now();
    -- Only what the app can really do: a typed name, with or without the phone's own lock. The lock of the
    -- practice's iPad proves nothing about the patient, so there it is a typed name at the practice.
    if new.device_id is not null then
      new.signature_method := 'typed_name_at_practice';
    elsif new.signature_method is distinct from 'typed_name_device_auth' then
      new.signature_method := 'typed_name';
    end if;
  else
    new.signed_name := null;
    new.signed_at := null;
    new.signature_method := null;
  end if;

  -- Every required question that is shown has an answer; a required consent box is ticked.
  if exists (
    select 1
    from jsonb_path_query(tpl.schema, '$.sections[*].fields[*] ? (@.required == true)') q
    where q ->> 'type' not in ('terms', 'note', 'signature', 'upload')
      and (
        q -> 'showIf' is null
        or case jsonb_typeof(q #> '{showIf,equals}')
             when 'boolean' then coalesce(new.answers -> (q #>> '{showIf,field}') = 'true', false) = (q #>> '{showIf,equals}')::boolean
             else coalesce(new.answers ->> (q #>> '{showIf,field}') = q #>> '{showIf,equals}', false)
           end)
      and coalesce(new.answers -> (q ->> 'id'), 'null') in ('null', '""', 'false', '[]')
  ) then
    raise exception 'Answer every required question before sending' using errcode = '23514';
  end if;

  if tpl.scoring ->> 'method' = 'sum' then
    for field in select jsonb_array_elements_text(tpl.scoring -> 'fields') loop
      if (new.answers ->> field) ~ '^\d+(\.\d+)?$' then
        total := total + (new.answers ->> field)::numeric;
      end if;
    end loop;
    new.score := total;
  else
    new.score := null;
  end if;

  new.content_sha256 := encode(sha256(convert_to((
    jsonb_build_object(
      'template', tpl.slug || '@' || tpl.version,
      'answers', new.answers,
      'signed_name', new.signed_name,
      'signed_at', new.signed_at,
      'signature_method', new.signature_method
    ) || case when new.device_id is null then '{}'::jsonb else jsonb_build_object(
      'given_first_names', new.given_first_names,
      'given_surname', new.given_surname,
      'given_birth_date', new.given_birth_date
    ) end)::text, 'UTF8')), 'hex');
  return new;
end;
$$;

-- ---------------------------------------------- the two things such an iPad can do

create function public.device_forms()
returns table (id uuid, slug text, version integer, kind text, title text, description text, schema jsonb, available_to_patients boolean)
language sql stable security definer set search_path = '' as $$
  select distinct on (t.slug) t.id, t.slug, t.version, t.kind, t.title, t.description, t.schema, t.available_to_patients
  from public.form_templates t
  join public.forms_devices d on d.id = nullif(auth.jwt() ->> 'forms_device', '')::uuid and d.ended_at is null
  where t.active and t.slug = any (d.form_slugs)
  order by t.slug, t.version desc
$$;

-- Sends one form in and answers with its reference. Asked twice with the same attempt (the first answer got lost
-- on the way), it keeps one form and gives the same reference again.
create function public.send_device_form(
  p_template uuid, p_attempt uuid, p_first_names text, p_surname text, p_birth_date date, p_answers jsonb, p_signed_name text
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  device public.forms_devices;
  kept   jsonb;
  ref    text;
begin
  select * into device from public.forms_devices d
  where d.id = nullif(auth.jwt() ->> 'forms_device', '')::uuid and d.ended_at is null;
  if not found then
    raise exception 'This iPad no longer takes forms' using errcode = '42501';
  end if;
  if coalesce(trim(p_first_names), '') = '' or coalesce(trim(p_surname), '') = '' or p_birth_date is null
     or p_birth_date < date '1900-01-01' or p_birth_date > current_date then
    raise exception 'Fill in the name and date of birth first' using errcode = '23514';
  end if;
  if p_attempt is null or jsonb_typeof(p_answers) is distinct from 'object' then
    raise exception 'This form could not be read' using errcode = '23514';
  end if;

  select s.reference into ref from public.form_submissions s where s.device_attempt = p_attempt and s.device_id = device.id;
  if found then
    return ref;
  end if;

  -- Only answers to questions of this form, and never a list: those name files, and this iPad sends none.
  select coalesce(jsonb_object_agg(a.key, a.value), '{}'::jsonb) into kept
  from jsonb_each(p_answers) a
  where jsonb_typeof(a.value) in ('string', 'number', 'boolean')
    and a.key in (
      select f ->> 'id'
      from public.form_templates t, jsonb_path_query(t.schema, '$.sections[*].fields[*]') f
      where t.id = p_template and f ->> 'type' <> 'upload');

  insert into public.form_submissions (template_id, device_attempt, given_first_names, given_surname, given_birth_date, answers, signed_name)
  select t.id, p_attempt, trim(p_first_names), trim(p_surname), p_birth_date, kept, trim(p_signed_name)
  from public.form_templates t
  where t.id = p_template and t.slug = any (device.form_slugs)
  on conflict (device_attempt) do nothing
  returning reference into ref;
  if ref is null then
    -- The same attempt at the same moment, or a form this iPad was not locked to.
    select s.reference into ref from public.form_submissions s where s.device_attempt = p_attempt and s.device_id = device.id;
    if ref is null then
      raise exception 'This form is no longer in use' using errcode = '23514';
    end if;
  end if;
  return ref;
end;
$$;

revoke execute on function public.device_forms() from public, anon, authenticated, service_role;
revoke execute on function public.send_device_form(uuid, uuid, text, text, date, jsonb, text) from public, anon, authenticated, service_role;
grant execute on function public.device_forms() to forms_device;
grant execute on function public.send_device_form(uuid, uuid, text, text, date, jsonb, text) to forms_device;

-- ------------------------------------------------- putting the form in a file

-- The practice's open request for this form is done once staff put the form in the patient's file, and open again
-- when it turns out to be the wrong file.
create function private.move_device_form() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  form text := (select t.slug from public.form_templates t where t.id = new.template_id);
begin
  if old.patient_id is not null then
    -- Unless the patient has sent the form since: then that one is the answer.
    update public.form_assignments a set submission_id = own.id, status = case when own.id is null then 'open' else 'done' end
    from public.form_assignments b
    left join lateral (
      select s.id from public.form_submissions s join public.form_templates t on t.id = s.template_id
      where s.patient_id = b.patient_id and s.id <> new.id and t.slug = b.template_slug and s.created_at >= b.created_at
      order by s.created_at limit 1) own on true
    where b.id = a.id and a.patient_id = old.patient_id and a.submission_id = new.id and a.status = 'done';
  end if;
  if new.patient_id is not null then
    update public.form_assignments a set status = 'done', submission_id = new.id
    where a.patient_id = new.patient_id and a.status = 'open' and a.template_slug = form
      -- A request made after the form was filled in asks for a new one.
      and a.created_at <= new.created_at;
  end if;
  return null;
end;
$$;
create trigger form_submissions_moved after update of patient_id on public.form_submissions
  for each row when (new.device_id is not null and new.patient_id is distinct from old.patient_id)
  execute function private.move_device_form();

-- As before, and taking something out of a file is in the log of that file: the patient saw it go in.
create or replace function private.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  rec     jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  was     jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) end;
  changed text[];
  col     text;
begin
  if tg_op = 'UPDATE' then
    select array_agg(n.key order by n.key) into changed
    from jsonb_each(rec) n
    where n.key <> 'updated_at' and n.value is distinct from (was -> n.key);
    foreach col in array array['role', 'require_staff_mfa', 'sick_note_signing', 'aes_provider', 'profile_id'] loop
      if tg_table_name in ('profiles', 'app_settings', 'practitioners') and col = any (changed) then
        changed := changed || format('%s: %s > %s', col, coalesce(was ->> col, 'none'), coalesce(rec ->> col, 'none'));
      end if;
    end loop;
  end if;
  insert into public.audit_log (actor, action, table_name, row_id, patient_id, changed_columns)
  values (
    (select auth.uid()),
    lower(tg_op),
    tg_table_name,
    rec ->> 'id',
    case when tg_table_name = 'patients' then (rec ->> 'id')::uuid else coalesce(rec ->> 'patient_id', was ->> 'patient_id')::uuid end,
    changed
  );
  return null;
end;
$$;

-- As before, and a request that is open again reminds the patient again.
create or replace function private.remind_form() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'open' and (tg_op = 'INSERT' or old.status is distinct from 'open') then
    perform private.add_reminder(
      new.patient_id, 'form', 'The practice asked you to fill in a form', null,
      now(), '/forms', new.id);
  elsif tg_op = 'UPDATE' and new.status <> 'open' and old.status = 'open' then
    perform private.clear_reminders(new.id);
  end if;
  return null;
end;
$$;

-- Makes a patient file from such a form and puts the form in it, both or neither. Two colleagues at the same
-- moment, or a second tap after a lost answer, must not leave two files for one patient: files are never deleted.
create function public.make_file_for_form(p_form uuid, p_details jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  form public.form_submissions;
  d    public.patients;
  made uuid;
begin
  if not private.is_staff() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select * into form from public.form_submissions where id = p_form for update;
  if not found or form.device_id is null then
    raise exception 'This form did not come from an iPad of the practice';
  end if;
  if form.patient_id is not null then
    raise exception 'This form is in a patient file already. A colleague may have handled it.';
  end if;

  d := jsonb_populate_record(null::public.patients, coalesce(p_details, '{}'));
  d.id_number := nullif(trim(d.id_number), '');
  if d.id_number is not null then
    -- One at a time for each ID number: two forms of the same patient may be handled at once.
    perform pg_advisory_xact_lock(hashtextextended('patient-id:' || d.id_number, 0));
    if exists (select 1 from public.patients p where p.id_number = d.id_number) then
      raise exception 'There is a file with this ID number already. Put the form in that file.';
    end if;
  end if;

  insert into public.patients (
    first_names, surname, id_number, date_of_birth, mobile, email, medical_aid_scheme, medical_aid_number, medical_aid_plan,
    dependant_code, main_member, next_of_kin_name, next_of_kin_relationship, next_of_kin_phone, referring_doctor)
  values (
    d.first_names, d.surname, d.id_number, d.date_of_birth, d.mobile, d.email, d.medical_aid_scheme, d.medical_aid_number, d.medical_aid_plan,
    d.dependant_code, d.main_member, d.next_of_kin_name, d.next_of_kin_relationship, d.next_of_kin_phone, d.referring_doctor)
  returning id into made;
  update public.form_submissions set patient_id = made where id = form.id;
  return made;
end;
$$;
revoke execute on function public.make_file_for_form(uuid, jsonb) from public, anon;
grant execute on function public.make_file_for_form(uuid, jsonb) to authenticated;

-- --------------------------------------------- the words of the signature

-- The first version says a fingerprint or phone PIN is part of signing. That is not so on the practice's iPad.
insert into public.form_templates (slug, version, kind, title, description, schema, scoring, available_to_patients, created_by)
select slug, 2, kind, title, description,
  replace(schema::text,
    'I understand that typing my name and confirming with my fingerprint, face or phone PIN is my electronic signature, and that it has the same effect as signing by hand.',
    'I understand that typing my name here and sending this form is my electronic signature, and that it has the same effect as signing by hand.')::jsonb,
  scoring, available_to_patients, null
from public.form_templates where slug = 'pre-consultation' and version = 1;
do $$
begin
  if (select count(distinct schema) from public.form_templates where slug = 'pre-consultation') <> 2 then
    raise exception 'The statement of the pre-consultation form was not found';
  end if;
end;
$$;
