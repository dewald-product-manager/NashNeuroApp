-- Sick notes (medical certificates) and prescriptions.
--
-- The law these follow (see reports/ and docs/PLAN.md, decision D6):
--   * Sick notes: HPCSA Ethical Rule 16 lists ten things a certificate must
--     contain; BCEA s23 requires it to be signed. sign_sick_note() refuses to
--     sign until every one is present, and freezes a snapshot of them.
--   * Prescriptions: Regulation 33 lists what a prescription must contain and
--     allows electronic scripts only with an advanced electronic signature
--     (AES, ECTA s13). HPCSA Rule 17(2) still requires a handwritten original
--     for Schedules 5 to 8, so a script with any such item is never issued
--     electronically: it becomes 'print_to_sign' for a wet-ink signature.
--   * ECTA s13(1): where a law requires a signature without naming a type, only an
--     advanced electronic signature (AES) will do. BCEA s23 and Rule 16 require the
--     sick note to be signed, so an ordinary electronic signature on it is arguable
--     (reports/, "Sick notes and prescriptions depend on advanced electronic signatures").
--   * So, until an accredited AES provider (LAWtrust, TrustFactory, Impression) is
--     connected, both documents are finalised in the app, every required detail is
--     checked and frozen, and the result is printed for a handwritten signature
--     ('print_to_sign'). An admin may let the doctor e-sign sick notes after taking
--     advice (app_settings.sick_note_signing = 'electronic'). Prescriptions go
--     electronic only when app_settings.aes_provider is set, which the app cannot do.
--   * Nothing is deleted; an issued document can only be voided, with a reason.

alter table public.app_settings
  add column sick_note_signing text not null default 'handwritten'
    check (sick_note_signing in ('handwritten', 'electronic')),
  -- Set on the server by the AES integration, never from the app (no grant below).
  add column aes_provider text;
grant update (sick_note_signing) on public.app_settings to authenticated;

create table public.sick_notes (
  id                  uuid primary key default gen_random_uuid(),
  serial              text not null unique default private.new_reference('SN'),
  patient_id          uuid not null references public.patients (id),
  practitioner_id     uuid not null references public.practitioners (id),
  employer_number     text check (char_length(employer_number) <= 40),           -- Rule 16(1)(c)
  examined_at         timestamptz not null,                                        -- (d) date and time
  basis               text not null check (basis in ('examination', 'patient_report')),  -- (e)
  diagnosis_disclosed boolean not null default false,                              -- (f) only with consent
  diagnosis_lay       text check (char_length(diagnosis_lay) <= 300),
  fitness             text not null check (fitness in ('unfit', 'light_duties')), -- (g)
  from_date           date not null,                                               -- (h) exact period
  to_date             date not null,
  status              text not null default 'draft'
                      check (status in ('draft', 'signed', 'print_to_sign', 'void')),
  issued_at           timestamptz,                                                 -- (i)
  snapshot            jsonb,
  content_sha256      text,
  signed_by           uuid references public.profiles (id),
  signature_level     text check (signature_level in ('handwritten', 'electronic', 'advanced_electronic')),
  void_reason         text,
  voided_at           timestamptz,
  created_by          uuid not null default auth.uid(),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint sick_note_period check (to_date >= from_date and to_date - from_date <= 365),
  constraint sick_note_diagnosis_needs_consent check (diagnosis_disclosed or diagnosis_lay is null)
);
create index sick_notes_patient on public.sick_notes (patient_id, created_at desc);

alter table public.sick_notes enable row level security;
revoke all on public.sick_notes from anon, authenticated;
grant select, insert, update on public.sick_notes to authenticated;
create policy "sick notes: own, once signed" on public.sick_notes
  for select to authenticated
  using (patient_id in (select private.my_patient_ids()) and status in ('signed', 'print_to_sign', 'void'));
create policy "sick notes: staff read" on public.sick_notes
  for select to authenticated using ((select private.is_staff()));
create policy "sick notes: staff draft" on public.sick_notes
  for insert to authenticated
  with check ((select private.is_staff()) and status = 'draft' and snapshot is null and signed_by is null);
create policy "sick notes: staff edit drafts" on public.sick_notes
  for update to authenticated
  using ((select private.is_staff()) and status = 'draft')
  with check ((select private.is_staff()) and status = 'draft' and snapshot is null and signed_by is null);
create trigger sick_notes_touch before update on public.sick_notes
  for each row execute function private.touch_updated_at();
create trigger sick_notes_audit after insert or update on public.sick_notes
  for each row execute function private.audit();

create table public.prescriptions (
  id                  uuid primary key default gen_random_uuid(),
  serial              text not null unique default private.new_reference('RX'),
  patient_id          uuid not null references public.patients (id),
  practitioner_id     uuid not null references public.practitioners (id),
  diagnosis_disclosed boolean not null default false,
  diagnosis           text check (char_length(diagnosis) <= 300),
  notes               text check (char_length(notes) <= 500),
  status              text not null default 'draft'
                      check (status in ('draft', 'signed', 'print_to_sign', 'void')),
  issued_at           timestamptz,
  snapshot            jsonb,
  content_sha256      text,
  signed_by           uuid references public.profiles (id),
  signature_level     text check (signature_level in ('electronic', 'advanced_electronic', 'handwritten')),
  void_reason         text,
  voided_at           timestamptz,
  created_by          uuid not null default auth.uid(),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint prescription_diagnosis_needs_consent check (diagnosis_disclosed or diagnosis is null)
);
create index prescriptions_patient on public.prescriptions (patient_id, created_at desc);

create table public.prescription_items (
  id              uuid primary key default gen_random_uuid(),
  prescription_id uuid not null references public.prescriptions (id),
  position        smallint not null default 1,
  medicine        text not null check (char_length(medicine) between 1 and 200),
  strength        text check (char_length(strength) <= 60),
  dosage_form     text check (char_length(dosage_form) <= 60),
  quantity        text not null check (char_length(quantity) between 1 and 40),
  quantity_words  text check (char_length(quantity_words) <= 120),  -- required for Schedule 6
  directions      text not null check (char_length(directions) between 1 and 300),
  schedule        smallint not null check (schedule between 0 and 8),
  repeats         smallint not null default 0 check (repeats between 0 and 11)
);

alter table public.prescriptions enable row level security;
revoke all on public.prescriptions from anon, authenticated;
grant select, insert, update on public.prescriptions to authenticated;
create policy "prescriptions: own, once issued" on public.prescriptions
  for select to authenticated
  using (patient_id in (select private.my_patient_ids()) and status in ('signed', 'print_to_sign', 'void'));
create policy "prescriptions: staff read" on public.prescriptions
  for select to authenticated using ((select private.is_staff()));
create policy "prescriptions: staff draft" on public.prescriptions
  for insert to authenticated
  with check ((select private.is_staff()) and status = 'draft' and snapshot is null and signed_by is null);
create policy "prescriptions: staff edit drafts" on public.prescriptions
  for update to authenticated
  using ((select private.is_staff()) and status = 'draft')
  with check ((select private.is_staff()) and status = 'draft' and snapshot is null and signed_by is null);
create trigger prescriptions_touch before update on public.prescriptions
  for each row execute function private.touch_updated_at();
create trigger prescriptions_audit after insert or update on public.prescriptions
  for each row execute function private.audit();

alter table public.prescription_items enable row level security;
revoke all on public.prescription_items from anon, authenticated;
grant select, insert, update, delete on public.prescription_items to authenticated;
create policy "items: with their prescription" on public.prescription_items
  for select to authenticated
  using (exists (select 1 from public.prescriptions p where p.id = prescription_id));
-- Items change only while the prescription is a draft (deleting a line from a draft is allowed).
create policy "items: staff edit drafts" on public.prescription_items
  for all to authenticated
  using ((select private.is_staff()) and exists (
    select 1 from public.prescriptions p where p.id = prescription_id and p.status = 'draft'))
  with check ((select private.is_staff()) and exists (
    select 1 from public.prescriptions p where p.id = prescription_id and p.status = 'draft'));

-- ------------------------------------------------------------- signing

create function private.signer_for(p_practitioner uuid) returns public.practitioners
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
  return pr;
end;
$$;

create function private.practice_block(pr public.practitioners) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  px public.practice;
begin
  select * into px from public.practice;
  if coalesce(trim(px.address), '') = '' then
    raise exception 'Add the practice address in Settings first' using errcode = '23514';
  end if;
  return jsonb_build_object(
    'practitioner', jsonb_build_object(
      'name', pr.full_name,
      'block_letters', upper(pr.initials || ' ' || pr.surname),
      'qualifications', pr.qualifications,
      'hpcsa_number', pr.hpcsa_number,
      'practice_number', coalesce(pr.practice_number, px.practice_number)),
    'practice', jsonb_build_object(
      'name', px.name, 'address', px.address, 'phone', px.phone, 'email', px.email));
end;
$$;

create function public.sign_sick_note(p_id uuid) returns public.sick_notes
language plpgsql security definer set search_path = '' as $$
declare
  n    public.sick_notes;
  pr   public.practitioners;
  pt   public.patients;
  snap jsonb;
  esign boolean := coalesce((select s.sick_note_signing = 'electronic' from public.app_settings s), false);
begin
  select * into n from public.sick_notes where id = p_id for update;
  if not found then
    raise exception 'Sick note not found';
  end if;
  pr := private.signer_for(n.practitioner_id);
  if n.status <> 'draft' then
    raise exception 'Only a draft can be signed' using errcode = '23514';
  end if;
  select * into pt from public.patients where id = n.patient_id;
  if n.examined_at > now() then
    raise exception 'The examination cannot be in the future' using errcode = '23514';
  end if;

  snap := private.practice_block(pr) || jsonb_build_object(
    'kind', 'sick_note',
    'serial', n.serial,
    'patient', jsonb_build_object(
      'name', concat_ws(' ', pt.title, pt.first_names, pt.surname),
      'id_number', pt.id_number),
    'certificate', jsonb_build_object(
      'employer_number', n.employer_number,
      'examined_at', n.examined_at,
      'basis', n.basis,
      'diagnosis', case when n.diagnosis_disclosed then n.diagnosis_lay end,
      'fitness', n.fitness,
      'from_date', n.from_date,
      'to_date', n.to_date,
      'issued_at', now()));

  update public.sick_notes set
    status = case when esign then 'signed' else 'print_to_sign' end,
    signature_level = case when esign then 'electronic' else 'handwritten' end,
    issued_at = now(), snapshot = snap, signed_by = (select auth.uid()),
    content_sha256 = encode(sha256(convert_to(snap::text, 'UTF8')), 'hex')
  where id = p_id
  returning * into n;
  return n;
end;
$$;

create function public.issue_prescription(p_id uuid) returns public.prescriptions
language plpgsql security definer set search_path = '' as $$
declare
  rx         public.prescriptions;
  pr         public.practitioners;
  pt         public.patients;
  items      jsonb;
  needs_wet  boolean;
  snap       jsonb;
  aes        boolean := (select s.aes_provider is not null from public.app_settings s);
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

  select jsonb_agg(jsonb_build_object(
           'medicine', i.medicine, 'strength', i.strength, 'dosage_form', i.dosage_form,
           'quantity', i.quantity, 'quantity_words', i.quantity_words, 'directions', i.directions,
           'schedule', i.schedule, 'repeats', i.repeats) order by i.position, i.medicine),
         -- Rule 17(2): Schedules 5 to 8 are always handwritten. Without an AES, everything is.
         bool_or(i.schedule >= 5) or not coalesce(aes, false)
  into items, needs_wet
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

  update public.prescriptions set
    status = case when needs_wet then 'print_to_sign' else 'signed' end,
    signature_level = case when needs_wet then 'handwritten' else 'advanced_electronic' end,
    issued_at = now(), snapshot = snap, signed_by = (select auth.uid()),
    content_sha256 = encode(sha256(convert_to(snap::text, 'UTF8')), 'hex')
  where id = p_id
  returning * into rx;
  return rx;
end;
$$;

-- Voiding keeps the document (and its history) but marks it as no longer valid.
create function public.void_clinical_document(p_kind text, p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_doctor() then
    raise exception 'Only the doctor can void this' using errcode = '42501';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'Give a reason' using errcode = '23514';
  end if;
  if p_kind = 'sick_note' then
    update public.sick_notes set status = 'void', void_reason = p_reason, voided_at = now()
    where id = p_id and status in ('signed', 'print_to_sign');
  elsif p_kind = 'prescription' then
    update public.prescriptions set status = 'void', void_reason = p_reason, voided_at = now()
    where id = p_id and status in ('signed', 'print_to_sign');
  else
    raise exception 'Unknown document type';
  end if;
  if not found then
    raise exception 'Only an issued document can be voided' using errcode = '23514';
  end if;
end;
$$;

-- Anyone holding a serial (an employer, a pharmacist) can check it is genuine.
-- It never shows the diagnosis or the medicines.
create function public.verify_document(p_serial text)
returns table (
  kind text, serial text, status text, issued_at timestamptz,
  practitioner text, hpcsa_number text, patient_initials text,
  valid_from date, valid_to date, item_count integer
)
language sql stable security definer set search_path = '' as $$
  select 'sick_note', n.serial, n.status, n.issued_at,
         n.snapshot #>> '{practitioner,name}', n.snapshot #>> '{practitioner,hpcsa_number}',
         upper(left(coalesce(p.first_names, ''), 1) || left(p.surname, 1)),
         n.from_date, n.to_date, null::integer
  from public.sick_notes n join public.patients p on p.id = n.patient_id
  where n.serial = upper(trim(p_serial)) and n.status in ('signed', 'print_to_sign', 'void')
  union all
  select 'prescription', r.serial, r.status, r.issued_at,
         r.snapshot #>> '{practitioner,name}', r.snapshot #>> '{practitioner,hpcsa_number}',
         upper(left(coalesce(p.first_names, ''), 1) || left(p.surname, 1)),
         null, null, jsonb_array_length(r.snapshot -> 'items')
  from public.prescriptions r join public.patients p on p.id = r.patient_id
  where r.serial = upper(trim(p_serial)) and r.status in ('signed', 'print_to_sign', 'void')
$$;

revoke execute on function public.sign_sick_note(uuid) from public, anon;
revoke execute on function public.issue_prescription(uuid) from public, anon;
revoke execute on function public.void_clinical_document(text, uuid, text) from public, anon;
grant execute on function public.sign_sick_note(uuid) to authenticated;
grant execute on function public.issue_prescription(uuid) to authenticated;
grant execute on function public.void_clinical_document(text, uuid, text) to authenticated;
grant execute on function public.verify_document(text) to anon, authenticated;
