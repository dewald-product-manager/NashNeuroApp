-- Digital forms: versioned templates, forms assigned to a patient, and
-- submissions that can never be edited once sent.
--
-- A template's questions are JSON (see src/forms/types.ts). Publishing a
-- change means inserting a new version; the old version stays, so every
-- submission keeps pointing at the exact questions the patient answered.

create table public.form_templates (
  id                    uuid primary key default gen_random_uuid(),
  slug                  text not null check (slug ~ '^[a-z0-9-]+$'),
  version               integer not null check (version > 0),
  kind                  text not null check (kind in ('intake', 'consent', 'outcome', 'general')),
  title                 text not null,
  description           text,
  schema                jsonb not null check (jsonb_typeof(schema -> 'sections') = 'array'),
  scoring               jsonb,          -- e.g. {"method": "sum", "fields": ["pain_now"]}
  available_to_patients boolean not null default true,
  active                boolean not null default true,
  created_by            uuid default auth.uid(),
  created_at            timestamptz not null default now(),
  unique (slug, version)
);

alter table public.form_templates enable row level security;
revoke all on public.form_templates from anon, authenticated;
grant select, insert, update on public.form_templates to authenticated;
create policy "templates: signed-in read active" on public.form_templates
  for select to authenticated using (active);
create policy "templates: staff read all" on public.form_templates
  for select to authenticated using ((select private.is_staff()));
create policy "templates: admin publishes" on public.form_templates
  for insert to authenticated with check ((select private.is_admin()));
create policy "templates: admin switches on and off" on public.form_templates
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create trigger form_templates_frozen before update on public.form_templates
  for each row execute function private.keep_columns('slug', 'version', 'kind', 'title', 'description', 'schema', 'scoring');

-- A form the practice asks a patient to complete (by slug: the latest active version is used).
create table public.form_assignments (
  id            uuid primary key default gen_random_uuid(),
  patient_id    uuid not null references public.patients (id),
  template_slug text not null,
  due_at        timestamptz,
  note          text check (char_length(note) <= 500),
  status        text not null default 'open' check (status in ('open', 'done', 'cancelled')),
  submission_id uuid,
  assigned_by   uuid default auth.uid(),
  created_at    timestamptz not null default now()
);

alter table public.form_assignments enable row level security;
revoke all on public.form_assignments from anon, authenticated;
grant select, insert, update on public.form_assignments to authenticated;
create policy "assignments: own" on public.form_assignments
  for select to authenticated using (patient_id in (select private.my_patient_ids()));
create policy "assignments: staff read" on public.form_assignments
  for select to authenticated using ((select private.is_staff()));
create policy "assignments: staff add" on public.form_assignments
  for insert to authenticated with check ((select private.is_staff()));
create policy "assignments: staff update" on public.form_assignments
  for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));
create trigger form_assignments_audit after insert or update on public.form_assignments
  for each row execute function private.audit();

create table public.form_submissions (
  id               uuid primary key default gen_random_uuid(),
  reference        text not null unique,
  template_id      uuid not null references public.form_templates (id),
  patient_id       uuid references public.patients (id),   -- empty until the account is linked
  submitted_by     uuid not null default auth.uid(),
  answers          jsonb not null check (jsonb_typeof(answers) = 'object' and octet_length(answers::text) <= 100000),
  signed_name      text check (char_length(signed_name) <= 200),
  signed_at        timestamptz,
  signature_method text,
  content_sha256   text,
  score            numeric,
  status           text not null default 'submitted' check (status in ('submitted', 'reviewed', 'filed')),
  reviewed_by      uuid references public.profiles (id),
  reviewed_at      timestamptz,
  filed_at         timestamptz,                             -- when reception filed it in GoodX
  created_at       timestamptz not null default now()
);
create index form_submissions_patient on public.form_submissions (patient_id, created_at desc);
create index form_submissions_status on public.form_submissions (status, created_at);

alter table public.form_submissions enable row level security;
revoke all on public.form_submissions from anon, authenticated;
grant select, insert, update on public.form_submissions to authenticated;
create policy "submissions: own" on public.form_submissions
  for select to authenticated
  using (submitted_by = (select auth.uid()) or patient_id in (select private.my_patient_ids()));
create policy "submissions: send own" on public.form_submissions
  for insert to authenticated
  with check (
    submitted_by = (select auth.uid())
    and (patient_id is null or patient_id in (select private.my_patient_ids()) or (select private.is_staff()))
  );
create policy "submissions: staff read" on public.form_submissions
  for select to authenticated using ((select private.is_staff()));
create policy "submissions: staff review" on public.form_submissions
  for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

-- Server-side facts about a submission: its reference, owner, time of signing, hash and score.
-- None of these can be supplied by the app.
create function private.prepare_submission() returns trigger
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
    new.signature_method := coalesce(new.signature_method, 'typed_name');
  else
    new.signed_name := null;
    new.signed_at := null;
    new.signature_method := null;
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
      'signed_at', new.signed_at
    )::text, 'UTF8')), 'hex');
  return new;
end;
$$;

create trigger form_submissions_prepare before insert on public.form_submissions
  for each row execute function private.prepare_submission();
create trigger form_submissions_frozen before update on public.form_submissions
  for each row execute function private.keep_columns(
    'reference', 'template_id', 'submitted_by', 'answers', 'signed_name', 'signed_at',
    'signature_method', 'content_sha256', 'score', 'created_at');
create trigger form_submissions_audit after insert or update on public.form_submissions
  for each row execute function private.audit();

-- Sending a form completes the matching open request from the practice.
create function private.complete_assignment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.patient_id is not null then
    update public.form_assignments a
    set status = 'done', submission_id = new.id
    where a.patient_id = new.patient_id
      and a.status = 'open'
      and a.template_slug = (select t.slug from public.form_templates t where t.id = new.template_id);
  end if;
  return null;
end;
$$;
create trigger form_submissions_complete after insert on public.form_submissions
  for each row execute function private.complete_assignment();

create or replace function private.adopt_unlinked(p_user uuid, p_patient uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.form_submissions set patient_id = p_patient where submitted_by = p_user and patient_id is null;
end;
$$;

-- ------------------------------------------------------------- the forms
-- Rebuilt from the NashNeuroSpine website (NashNeuroSurgery repo):
--   pre-consultation  nns/content/intake.py + shared/field-rules.js (INTAKE_KINDS)
--   enquiry           shared/enquiry-schema.js (WhatsApp dropped: HPCSA Booklets 10 and 16)
--   call-back         shared/callback-schema.js
-- plus a 0-10 numeric pain rating, which needs no licence.

insert into public.form_templates (slug, version, kind, title, description, schema, created_by) values
('pre-consultation', 1, 'intake', 'Pre-consultation form',
 'For new patients, once the consultation has been confirmed.',
 $json$
{
  "intro": "Complete this once your consultation has been confirmed. It takes about five minutes and saves time at reception on the day.",
  "sections": [
    {
      "id": "patient",
      "title": "Patient details",
      "description": "The person who will be seen by Dr Munthree.",
      "fields": [
        {"id": "email", "type": "email", "label": "Email address", "placeholder": "name@example.co.za", "required": true, "rule": "email", "prefill": "email", "autoComplete": "email"},
        {"id": "title", "type": "radio", "label": "Title", "options": ["Mr", "Mrs", "Miss"]},
        {"id": "surname", "type": "text", "label": "Surname", "required": true, "rule": "name", "prefill": "surname", "autoComplete": "family-name"},
        {"id": "firstNames", "type": "text", "label": "First name", "rule": "name", "prefill": "first_names", "autoComplete": "given-name"},
        {"id": "idNumber", "type": "text", "label": "ID number", "help": "A 13-digit South African ID number, or a passport number.", "rule": "idOrPassport", "keyboard": "numeric", "prefill": "id_number"},
        {"id": "language", "type": "text", "label": "Home language"},
        {"id": "dob", "type": "date", "label": "Date of birth", "placeholder": "DD / MM / YYYY", "rule": "dob", "prefill": "date_of_birth"},
        {"id": "age", "type": "text", "label": "Age", "rule": "age", "keyboard": "numeric"},
        {"id": "dependants", "type": "text", "label": "Number of dependants", "rule": "count", "keyboard": "numeric"},
        {"id": "occupation", "type": "text", "label": "Occupation"},
        {"id": "mobile", "type": "tel", "label": "Cell number", "placeholder": "072 000 0000", "required": true, "rule": "mobile", "keyboard": "phone", "prefill": "mobile", "autoComplete": "tel"},
        {"id": "height", "type": "text", "label": "Height (cm)", "rule": "height", "keyboard": "numeric"},
        {"id": "weight", "type": "text", "label": "Weight (kg)", "rule": "weight", "keyboard": "numeric"}
      ]
    },
    {
      "id": "account",
      "title": "Person responsible for the account",
      "description": "If the patient is responsible, tick the box. Otherwise, fill in the person's own details below.",
      "fields": [
        {"id": "accSameAsPatient", "type": "checkbox", "label": "Who is responsible for the account?", "checkLabel": "The patient is responsible for the account"},
        {"id": "accName", "type": "text", "label": "Full name", "rule": "name", "showIf": {"field": "accSameAsPatient", "equals": false}},
        {"id": "accId", "type": "text", "label": "ID number", "rule": "idOrPassport", "keyboard": "numeric", "showIf": {"field": "accSameAsPatient", "equals": false}},
        {"id": "accAddress", "type": "textarea", "label": "Home address", "showIf": {"field": "accSameAsPatient", "equals": false}},
        {"id": "accCode", "type": "text", "label": "Code", "rule": "postal", "keyboard": "numeric", "showIf": {"field": "accSameAsPatient", "equals": false}},
        {"id": "accTelHome", "type": "tel", "label": "Telephone (home)", "rule": "phone", "keyboard": "phone", "showIf": {"field": "accSameAsPatient", "equals": false}},
        {"id": "accPostal", "type": "textarea", "label": "Postal address", "showIf": {"field": "accSameAsPatient", "equals": false}},
        {"id": "accPostalCode", "type": "text", "label": "Postal code", "rule": "postal", "keyboard": "numeric", "showIf": {"field": "accSameAsPatient", "equals": false}},
        {"id": "accCell", "type": "tel", "label": "Cell number", "rule": "mobile", "keyboard": "phone", "showIf": {"field": "accSameAsPatient", "equals": false}},
        {"id": "accEmployer", "type": "text", "label": "Employer", "showIf": {"field": "accSameAsPatient", "equals": false}},
        {"id": "accTelWork", "type": "tel", "label": "Telephone (work)", "rule": "phone", "keyboard": "phone", "showIf": {"field": "accSameAsPatient", "equals": false}}
      ]
    },
    {
      "id": "medical-aid",
      "title": "Medical aid details",
      "description": "Bring your membership card to the consultation.",
      "fields": [
        {"id": "scheme", "type": "text", "label": "Name of fund", "help": "Leave blank if you are paying privately.", "prefill": "medical_aid_scheme"},
        {"id": "membershipNumber", "type": "text", "label": "Membership number", "rule": "member", "prefill": "medical_aid_number"},
        {"id": "dependantCode", "type": "text", "label": "Dependant code", "rule": "dependantCode", "keyboard": "numeric", "prefill": "dependant_code"},
        {"id": "plan", "type": "text", "label": "Plan or option type", "prefill": "medical_aid_plan"},
        {"id": "mainMember", "type": "text", "label": "Main member's full name", "rule": "name", "prefill": "main_member"}
      ]
    },
    {
      "id": "gap-cover",
      "title": "Gap cover details",
      "fields": [
        {"id": "gapCover", "type": "radio", "label": "Gap cover", "options": ["Yes", "No"]},
        {"id": "gapInsurer", "type": "text", "label": "Insurance company", "showIf": {"field": "gapCover", "equals": "Yes"}},
        {"id": "gapMembership", "type": "text", "label": "Membership number", "rule": "member", "showIf": {"field": "gapCover", "equals": "Yes"}}
      ]
    },
    {
      "id": "next-of-kin",
      "title": "Next of kin",
      "fields": [
        {"id": "kinName", "type": "text", "label": "Full name", "rule": "name", "prefill": "next_of_kin_name"},
        {"id": "kinRelationship", "type": "text", "label": "Relationship", "prefill": "next_of_kin_relationship"},
        {"id": "kinAddress", "type": "textarea", "label": "Address"},
        {"id": "kinPhone", "type": "tel", "label": "Telephone", "rule": "phone", "keyboard": "phone", "prefill": "next_of_kin_phone"}
      ]
    },
    {
      "id": "referred-by",
      "title": "Referred by",
      "fields": [
        {"id": "referrer", "type": "text", "label": "Name", "rule": "name", "prefill": "referring_doctor"},
        {"id": "referrerAddress", "type": "textarea", "label": "Address"},
        {"id": "referrerPhone", "type": "tel", "label": "Telephone", "rule": "phone", "keyboard": "phone"}
      ]
    },
    {
      "id": "documents",
      "title": "Documents to send",
      "description": "Attach anything the practice should have before your visit: your ID, medical aid card, the referral letter, scan reports, or photographs of documents taken with your phone.",
      "fields": [
        {"id": "documents", "type": "upload", "label": "Upload documents", "help": "PDF or photos, up to 8 files."}
      ]
    },
    {
      "id": "terms",
      "title": "Account terms",
      "fields": [
        {"id": "terms", "type": "terms", "items": [
          "Please note this practice charges Private Medical rates.",
          "In the case of your medical aid not paying the full account, the member will be liable for the balance.",
          "This account remains your responsibility until paid in full."
        ]},
        {"id": "acceptTerms", "type": "consent", "label": "Terms", "text": "I understand and accept the terms above.", "required": true},
        {"id": "popia", "type": "note", "label": "Information handling", "text": "Your personal and health information is processed to provide care and to administer your account, as set out in the privacy notice. It is kept confidential and is shared only where the law allows or requires it, for example with your medical aid for payment."},
        {"id": "signature", "type": "signature", "label": "Sign this form", "statement": "I confirm that the details in this form are correct and that the practice may keep and use them to care for me and to administer my account. I understand that typing my name and confirming with my fingerprint, face or phone PIN is my electronic signature, and that it has the same effect as signing by hand."},
        {"id": "sendConsent", "type": "consent", "label": "Send this form to the practice", "text": "I confirm the details above are correct and that the practice may receive this form and any documents I have attached.", "required": true}
      ]
    }
  ]
}
 $json$::jsonb, null),

('enquiry', 1, 'general', 'Ask the practice',
 'A question about an appointment, a referral, a quote or your account.',
 $json$
{
  "intro": "Tell the practice what you need and how to reach you. For a medical emergency, call 10177 or 112, or go to your nearest emergency unit.",
  "sections": [
    {
      "id": "enquiry",
      "title": "Your enquiry",
      "fields": [
        {"id": "role", "type": "radio", "label": "I am asking as", "options": [["patient", "The patient"], ["family", "Family member or carer"], ["other", "Other"]]},
        {"id": "category", "type": "select", "label": "What is it about?", "required": true, "options": [
          ["new_consultation", "New consultation"],
          ["follow_up", "Follow-up appointment"],
          ["doctor_referral", "Referral from a doctor"],
          ["procedure_quote", "Procedure estimate (quote)"],
          ["records_review", "Pre-visit records review"],
          ["second_opinion", "Second opinion"],
          ["administrative", "Administrative or account query"],
          ["other", "Something else"]
        ]},
        {"id": "referral", "type": "radio", "label": "Do you have a referral?", "options": [["has_referral", "I have a referral"], ["no_referral", "Not yet"], ["not_applicable", "Not applicable"]]},
        {"id": "timeframe", "type": "radio", "label": "When would you like to be seen?", "options": [["asap", "As soon as possible"], ["within_3_months", "Within the next 3 months"], ["later", "In 3 months or later"], ["exploring", "Still exploring options"]]},
        {"id": "contactMethod", "type": "radio", "label": "How should the practice reply?", "options": [["app", "A message in this app"], ["phone", "Phone call"], ["email", "Email"]]},
        {"id": "phone", "type": "tel", "label": "Phone number", "rule": "phone", "keyboard": "phone", "prefill": "mobile", "showIf": {"field": "contactMethod", "equals": "phone"}},
        {"id": "contactTime", "type": "radio", "label": "Best time to call", "options": [["morning", "Morning"], ["afternoon", "Afternoon"], ["evening", "Evening"]], "showIf": {"field": "contactMethod", "equals": "phone"}},
        {"id": "language", "type": "text", "label": "Preferred language", "maxLength": 40},
        {"id": "message", "type": "textarea", "label": "Your message", "required": true, "maxLength": 600},
        {"id": "consent", "type": "consent", "label": "Contact", "text": "The practice may contact me about this enquiry.", "required": true}
      ]
    }
  ]
}
 $json$::jsonb, null),

('call-back', 1, 'general', 'Request a call back',
 'Leave your number and the practice will phone you.',
 $json$
{
  "intro": "Leave your number and a short note, and the practice will phone you back during office hours.",
  "sections": [
    {
      "id": "call-back",
      "title": "Call me back",
      "fields": [
        {"id": "name", "type": "text", "label": "Your name", "required": true, "rule": "name", "prefill": "full_name", "maxLength": 100},
        {"id": "phone", "type": "tel", "label": "Phone number", "required": true, "rule": "phone", "keyboard": "phone", "prefill": "mobile"},
        {"id": "topic", "type": "select", "label": "What would you like to discuss?", "options": [
          ["back_neck_pain", "Back or neck pain"],
          ["sciatica_nerve", "Sciatica or nerve pain"],
          ["disc_problem", "A disc problem"],
          ["brain_condition", "A brain condition"],
          ["scan_result", "A scan result to discuss"],
          ["second_opinion", "A second opinion"],
          ["follow_up", "A follow-up appointment"],
          ["referral", "A referral from another doctor"],
          ["other", "Something else"]
        ]},
        {"id": "detail", "type": "textarea", "label": "Anything else? (optional)", "maxLength": 160},
        {"id": "consent", "type": "consent", "label": "Contact", "text": "The practice may phone me on this number.", "required": true}
      ]
    }
  ]
}
 $json$::jsonb, null);

insert into public.form_templates (slug, version, kind, title, description, schema, scoring, available_to_patients, created_by) values
('pain-score', 1, 'outcome', 'Pain check-in',
 'A 0 to 10 pain rating, so you and the doctor can see how it changes over time.',
 $json$
{
  "intro": "Rate your pain from 0 (no pain) to 10 (the worst pain you can imagine).",
  "sections": [
    {
      "id": "pain",
      "title": "Your pain",
      "fields": [
        {"id": "pain_now", "type": "scale", "label": "Your pain right now", "min": 0, "max": 10, "minLabel": "No pain", "maxLabel": "Worst imaginable", "required": true},
        {"id": "pain_worst_week", "type": "scale", "label": "Your worst pain in the past 7 days", "min": 0, "max": 10, "minLabel": "No pain", "maxLabel": "Worst imaginable"},
        {"id": "notes", "type": "textarea", "label": "Anything the doctor should know? (optional)", "maxLength": 500}
      ]
    }
  ]
}
 $json$::jsonb,
 '{"method": "sum", "fields": ["pain_now"]}'::jsonb, true, null);
