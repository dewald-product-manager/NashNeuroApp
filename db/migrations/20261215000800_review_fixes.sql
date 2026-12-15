-- What a review of the whole app found before its first install, put right.
--
--   * The payment functions get their own table grants: Supabase stopped giving them by default.
--   * Someone who uploaded a document no longer keeps access to it because they uploaded it:
--     staff need their second step, and former staff lose it.
--   * Role, settings, practice and doctor changes are written to the audit log, and the
--     practice always keeps an admin.
--   * Bookings cannot come back from cancelled; payments waiting on a card page can be settled.
--   * The doctor signs exactly the draft that was on their screen.
--   * Drafts can be thrown away, accounts unlinked, and a conversation starts with its first message.

-- ---------------------------------------------------- grants for the server

grant select, update on public.payment_requests to service_role;
grant select, insert on public.payment_events to service_role;

-- ------------------------------------------------- documents and forms: own

drop policy "documents: own" on public.documents;
create policy "documents: own" on public.documents
  for select to authenticated
  using (
    (uploaded_by = (select auth.uid()) and direction = 'from_patient' and split_part(storage_path, '/', 1) = 'uploads')
    or (
      patient_id in (select private.my_patient_ids())
      and direction = 'to_patient'
      and status = 'available'
      and not clinician_hold
      and voided_at is null
    )
  );

drop policy "submissions: own" on public.form_submissions;
create policy "submissions: own" on public.form_submissions
  for select to authenticated
  using (
    patient_id in (select private.my_patient_ids())
    or (submitted_by = (select auth.uid()) and patient_id is null));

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
  new.status       := 'submitted';
  new.reviewed_by  := null;
  new.reviewed_at  := null;
  new.filed_at     := null;
  new.created_at   := now();

  if new.patient_id is null then
    select p.id into new.patient_id from public.patients p where p.user_id = (select auth.uid());
  end if;

  if jsonb_path_exists(tpl.schema, '$.sections[*].fields[*] ? (@.type == "signature")') then
    if coalesce(trim(new.signed_name), '') = '' then
      raise exception 'This form must be signed' using errcode = '23514';
    end if;
    new.signed_at := now();
    -- Only what the app can really do: a typed name, with or without the phone's own lock.
    if new.signature_method is distinct from 'typed_name_device_auth' then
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

  new.content_sha256 := encode(sha256(convert_to(
    jsonb_build_object(
      'template', tpl.slug || '@' || tpl.version,
      'answers', new.answers,
      'signed_name', new.signed_name,
      'signed_at', new.signed_at,
      'signature_method', new.signature_method
    )::text, 'UTF8')), 'hex');
  return new;
end;
$$;


-- A document the practice released: tell the patient. A signed sick note or
-- prescription has its own reminder (private.remind_issued).
create function private.remind_document() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  shown boolean := new.direction = 'to_patient' and new.status = 'available' and not new.clinician_hold and new.voided_at is null;
  before boolean := false;
begin
  if new.patient_id is null or new.direction <> 'to_patient' then
    return null;
  end if;
  if tg_op = 'UPDATE' then
    before := old.status = 'available' and not old.clinician_hold and old.voided_at is null;
  end if;
  if before and not shown then
    perform private.clear_reminders(new.id);
  elsif shown and not before
    and not exists (select 1 from public.sick_notes where signed_document_id = new.id)
    and not exists (select 1 from public.prescriptions where signed_document_id = new.id) then
    perform private.add_reminder(new.patient_id, 'document', 'The practice sent you a document', null, now(), '/records', new.id);
  end if;
  return null;
end;
$$;
create trigger documents_remind after insert or update on public.documents
  for each row execute function private.remind_document();

-- -------------------------------------------------------------- audit log

-- As before, plus the old and new value of a role and of the staff second step: not health data,
-- and the changes that decide who can see everything.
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
    case when tg_table_name = 'patients' then (rec ->> 'id')::uuid else (rec ->> 'patient_id')::uuid end,
    changed
  );
  return null;
end;
$$;
create trigger profiles_audit after insert or update or delete on public.profiles
  for each row execute function private.audit();
create trigger app_settings_audit after update on public.app_settings
  for each row execute function private.audit();
create trigger practitioners_audit after insert or update on public.practitioners
  for each row execute function private.audit();
create trigger practice_audit after update on public.practice
  for each row execute function private.audit();
create trigger link_requests_audit after insert or update on public.account_link_requests
  for each row execute function private.audit();
create trigger data_requests_audit after insert or update on public.data_requests
  for each row execute function private.audit();

-- The log may not give away what the patient cannot see yet: a result on hold, an unsigned draft.
drop policy "audit: own file" on public.audit_log;
create policy "audit: own file" on public.audit_log
  for select to authenticated
  using (
    patient_id in (select private.my_patient_ids())
    and (table_name <> 'documents' or exists (select 1 from public.documents d where d.id::text = row_id))
    and (table_name <> 'sick_notes' or exists (select 1 from public.sick_notes n where n.id::text = row_id))
    and (table_name <> 'prescriptions' or exists (select 1 from public.prescriptions r where r.id::text = row_id))
  );

create function private.keep_an_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'admin' and new.role <> 'admin' then
    if old.id = (select auth.uid()) then
      raise exception 'You cannot take away your own admin role. Ask another admin.' using errcode = '23514';
    end if;
    if not exists (select 1 from public.profiles p where p.role = 'admin' and p.id <> old.id) then
      raise exception 'The practice needs at least one admin' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
create trigger profiles_keep_admin before update on public.profiles
  for each row execute function private.keep_an_admin();

-- ---------------------------------------------------------------- bookings

create function private.check_appointment_status() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status is not distinct from old.status then
    return new;
  end if;
  if not (
    (old.status = 'requested' and new.status in ('confirmed', 'declined', 'cancelled'))
    or (old.status = 'confirmed' and new.status in ('cancelled', 'completed', 'no_show'))
    -- a wrong tap on the day can be put right
    or (old.status in ('completed', 'no_show') and new.status in ('completed', 'no_show', 'confirmed'))
  ) then
    raise exception 'This booking is already %. Refresh the diary.',
      case old.status when 'no_show' then 'marked as missed' else old.status end using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger appointments_a_status before update on public.appointments
  for each row execute function private.check_appointment_status();

-- As before, but staff may also book a time that starts within two hours (a walk-in).
create or replace function public.available_slots(p_type uuid, p_from date, p_days integer default 14)
returns table (starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with settings as (
    select coalesce((select timezone from public.practice), 'Africa/Johannesburg') as tz
  ),
  kind as (
    select t.duration_minutes from public.appointment_types t
    where t.id = p_type and t.active and (t.bookable_online or private.is_staff())
  ),
  days as (
    select (p_from + n)::date as d
    from generate_series(0, least(greatest(coalesce(p_days, 14), 1), 60) - 1) n
  ),
  slots as (
    select (s.local_start at time zone st.tz) as starts_at,
           ((s.local_start + make_interval(mins => k.duration_minutes)) at time zone st.tz) as ends_at
    from settings st
    cross join kind k
    cross join days
    join public.availability a on a.active and a.weekday = extract(dow from days.d)::int
    cross join lateral generate_series(
      days.d + a.start_time,
      days.d + a.end_time - make_interval(mins => k.duration_minutes),
      make_interval(mins => k.duration_minutes)
    ) as s(local_start)
  )
  select s.starts_at, s.ends_at
  from slots s
  where s.starts_at > now() + case when private.is_staff() then interval '0' else interval '2 hours' end
    and not exists (
      select 1 from public.appointments a
      where a.status in ('requested', 'confirmed') and a.starts_at < s.ends_at and s.starts_at < a.ends_at)
    and not exists (
      select 1 from public.availability_blocks b
      where b.starts_at < s.ends_at and s.starts_at < b.ends_at)
  order by s.starts_at
$$;


-- ---------------------------------------------------------------- payments

-- A patient who opened the card page and then paid at the desk: staff can settle or cancel that too.
-- A card payment that still arrives afterwards is logged as 'duplicate' by the webhook, to refund.
drop policy "payments: staff cancel or take at desk" on public.payment_requests;
create policy "payments: staff cancel or take at desk" on public.payment_requests
  for update to authenticated
  using ((select private.is_staff()) and status in ('open', 'pending', 'failed'))
  with check (
    (select private.is_staff())
    and (status in ('open', 'cancelled') or (status = 'paid' and provider = 'desk'))
  );
alter table public.payment_events drop constraint payment_events_outcome_check;
alter table public.payment_events add constraint payment_events_outcome_check
  check (outcome in ('applied', 'ignored', 'mismatch', 'rejected', 'duplicate'));

-- ------------------------------------------------- signing what was on screen

-- Saves a draft prescription and its lines in one step; returns its version.
create function public.save_prescription_draft(p_id uuid, p_draft jsonb, p_items jsonb) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  version timestamptz;
begin
  if not private.is_staff() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  update public.prescriptions set
    practitioner_id = (p_draft ->> 'practitioner_id')::uuid,
    diagnosis_disclosed = coalesce((p_draft ->> 'diagnosis_disclosed')::boolean, false),
    diagnosis = nullif(trim(p_draft ->> 'diagnosis'), ''),
    notes = nullif(trim(p_draft ->> 'notes'), '')
  where id = p_id and status = 'draft'
  returning updated_at into version;
  if not found then
    raise exception 'This prescription is no longer a draft. Go back and open it again.' using errcode = '23514';
  end if;
  delete from public.prescription_items where prescription_id = p_id;
  insert into public.prescription_items (
    prescription_id, position, medicine, strength, dosage_form, quantity, quantity_words, directions, schedule, repeats)
  select p_id, n, trim(i ->> 'medicine'), nullif(trim(i ->> 'strength'), ''), nullif(trim(i ->> 'dosage_form'), ''),
         trim(i ->> 'quantity'), nullif(trim(i ->> 'quantity_words'), ''), trim(i ->> 'directions'),
         coalesce((i ->> 'schedule')::smallint, 0), coalesce((i ->> 'repeats')::smallint, 0)
  from jsonb_array_elements(p_items) with ordinality as x(i, n);
  return version;
end;
$$;

-- Lines change only through the function above, so every change gives the draft a new version.
revoke insert, update, delete on public.prescription_items from authenticated;

-- The doctor signs the version they saved and saw; a colleague's later edit stops it.
create function public.sign_sick_note(p_id uuid, p_version timestamptz) returns public.sick_notes
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_doctor() then
    raise exception 'Only the doctor can sign this' using errcode = '42501';
  end if;
  perform 1 from public.sick_notes where id = p_id and updated_at = p_version for update;
  if not found then
    raise exception 'Someone changed this note while it was open. Go back, open it again and check it.' using errcode = '23514';
  end if;
  return public.sign_sick_note(p_id);
end;
$$;
create function public.issue_prescription(p_id uuid, p_version timestamptz) returns public.prescriptions
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_doctor() then
    raise exception 'Only the doctor can issue this' using errcode = '42501';
  end if;
  perform 1 from public.prescriptions where id = p_id and updated_at = p_version for update;
  if not found then
    raise exception 'Someone changed this prescription while it was open. Go back, open it again and check it.' using errcode = '23514';
  end if;
  return public.issue_prescription(p_id);
end;
$$;
revoke execute on function public.sign_sick_note(uuid) from public, anon, authenticated;
revoke execute on function public.issue_prescription(uuid) from public, anon, authenticated;

-- Drafts are not yet part of the clinical record, so a wrong one can go. The log keeps that it existed.
create function public.discard_draft(p_kind text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  the_patient uuid;
begin
  if not private.is_staff() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if p_kind = 'sick_note' then
    delete from public.sick_notes where id = p_id and status = 'draft' returning patient_id into the_patient;
  elsif p_kind = 'prescription' then
    perform 1 from public.prescriptions where id = p_id and status = 'draft' for update;
    if found then
      delete from public.prescription_items where prescription_id = p_id;
      delete from public.prescriptions where id = p_id returning patient_id into the_patient;
    end if;
  else
    raise exception 'Unknown document type';
  end if;
  if the_patient is null then
    raise exception 'Only a draft can be thrown away' using errcode = '23514';
  end if;
  insert into public.audit_log (actor, action, table_name, row_id, patient_id)
  values ((select auth.uid()), 'delete', case p_kind when 'sick_note' then 'sick_notes' else 'prescriptions' end, p_id::text, the_patient);
end;
$$;

-- No reminder for a visit that is already over (a walk-in written down later, or a status put right).
create or replace function private.remind_appointment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  tz text := coalesce((select timezone from public.practice), 'Africa/Johannesburg');
begin
  if new.status = 'confirmed' and new.starts_at > now() and (tg_op = 'INSERT' or old.status is distinct from 'confirmed'
                                   or old.starts_at is distinct from new.starts_at) then
    perform private.add_reminder(
      new.patient_id, 'appointment', 'Your appointment with the practice',
      to_char(new.starts_at at time zone tz, 'FMDay FMDD FMMonth "at" HH24:MI'),
      greatest(new.starts_at - interval '1 day', now()), '/appointments', new.id);
  elsif tg_op = 'UPDATE' and new.status in ('declined', 'cancelled', 'completed', 'no_show')
        and old.status is distinct from new.status then
    perform private.clear_reminders(new.id);
  end if;
  return null;
end;
$$;

-- -------------------------------------------------------- linking and messages

-- Undoes a wrong link. Forms and uploads that came in through the account stay on the
-- file for staff to check; the numbers returned say how many to look at.
create function public.unlink_account(p_patient uuid) returns table (forms integer, uploads integer)
language plpgsql security definer set search_path = '' as $$
declare
  who uuid;
begin
  if not private.is_staff() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select user_id into who from public.patients where id = p_patient for update;
  if who is null then
    raise exception 'This patient file is not linked to an account' using errcode = '23514';
  end if;
  update public.patients set user_id = null where id = p_patient;
  return query select
    (select count(*)::int from public.form_submissions s where s.patient_id = p_patient and s.submitted_by = who),
    (select count(*)::int from public.documents d where d.patient_id = p_patient and d.uploaded_by = who);
end;
$$;

-- A conversation and its first message together, for patients and staff alike: the caller's own rules apply.
create function public.start_thread(p_patient uuid, p_subject text, p_category text, p_body text) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  thread uuid := gen_random_uuid();
begin
  insert into public.message_threads (id, patient_id, subject, category) values (thread, p_patient, trim(p_subject), p_category);
  insert into public.messages (thread_id, body) values (thread, trim(p_body));
  return thread;
end;
$$;

revoke execute on function public.save_prescription_draft(uuid, jsonb, jsonb) from public, anon;
revoke execute on function public.sign_sick_note(uuid, timestamptz) from public, anon;
revoke execute on function public.issue_prescription(uuid, timestamptz) from public, anon;
revoke execute on function public.discard_draft(text, uuid) from public, anon;
revoke execute on function public.unlink_account(uuid) from public, anon;
revoke execute on function public.start_thread(uuid, text, text, text) from public, anon;
grant execute on function public.save_prescription_draft(uuid, jsonb, jsonb) to authenticated;
grant execute on function public.sign_sick_note(uuid, timestamptz) to authenticated;
grant execute on function public.issue_prescription(uuid, timestamptz) to authenticated;
grant execute on function public.discard_draft(text, uuid) to authenticated;
grant execute on function public.unlink_account(uuid) to authenticated;
grant execute on function public.start_thread(uuid, text, text, text) to authenticated;
