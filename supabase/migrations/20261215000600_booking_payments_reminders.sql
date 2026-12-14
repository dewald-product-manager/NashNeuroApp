-- Booking, payment requests and reminders.
--
--   * Patients ask for a slot; staff confirm it. A patient can never write to
--     the appointments table directly, only through request_appointment(), which
--     checks the slot is really free.
--   * Payments: the practice raises a payment request; the patient pays on the
--     payment provider's own page (the app never sees card details). Only the
--     payment webhook (service role) or staff marking a payment taken at the desk
--     can set a request to paid.
--   * Reminders are rows the app turns into local notifications. Their text is
--     generic on purpose: nothing clinical shows on a lock screen.

-- ------------------------------------------------------------- booking

create table public.appointment_types (
  id               uuid primary key default gen_random_uuid(),
  name             text not null check (char_length(name) between 1 and 80),
  description      text check (char_length(description) <= 300),
  duration_minutes smallint not null check (duration_minutes between 5 and 240),
  mode             text not null default 'in_person' check (mode in ('in_person', 'telehealth')),
  bookable_online  boolean not null default true,
  active           boolean not null default true,
  position         smallint not null default 100,
  created_at       timestamptz not null default now()
);
insert into public.appointment_types (name, description, duration_minutes, position) values
  ('New consultation', 'A first visit about a new problem. Bring your scans and referral letter.', 30, 10),
  ('Follow-up consultation', 'A visit about a problem the doctor already knows about.', 15, 20),
  ('Post-operative review', 'A check after your operation.', 15, 30);

alter table public.appointment_types enable row level security;
revoke all on public.appointment_types from anon, authenticated;
grant select, insert, update on public.appointment_types to authenticated;
create policy "appointment types: signed-in read active" on public.appointment_types
  for select to authenticated using (active and bookable_online);
create policy "appointment types: staff read all" on public.appointment_types
  for select to authenticated using ((select private.is_staff()));
create policy "appointment types: admin adds" on public.appointment_types
  for insert to authenticated with check ((select private.is_admin()));
create policy "appointment types: admin updates" on public.appointment_types
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

-- Weekly consulting hours, in the practice's time zone. weekday: 0 Sunday .. 6 Saturday.
create table public.availability (
  id         uuid primary key default gen_random_uuid(),
  weekday    smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time   time not null,
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  constraint availability_window check (end_time > start_time)
);

-- Leave, theatre days and other times nobody can book.
create table public.availability_blocks (
  id         uuid primary key default gen_random_uuid(),
  starts_at  timestamptz not null,
  ends_at    timestamptz not null,
  reason     text check (char_length(reason) <= 200),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  constraint availability_block_window check (ends_at > starts_at)
);

alter table public.availability enable row level security;
revoke all on public.availability from anon, authenticated;
grant select, insert, update on public.availability to authenticated;
create policy "availability: staff read" on public.availability
  for select to authenticated using ((select private.is_staff()));
create policy "availability: staff add" on public.availability
  for insert to authenticated with check ((select private.is_staff()));
create policy "availability: staff update" on public.availability
  for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

alter table public.availability_blocks enable row level security;
revoke all on public.availability_blocks from anon, authenticated;
grant select, insert, update, delete on public.availability_blocks to authenticated;
create policy "blocks: staff manage" on public.availability_blocks
  for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create table public.appointments (
  id                  uuid primary key default gen_random_uuid(),
  reference           text not null unique default private.new_reference('AP'),
  patient_id          uuid not null references public.patients (id),
  appointment_type_id uuid not null references public.appointment_types (id),
  starts_at           timestamptz not null,
  ends_at             timestamptz not null,
  status              text not null default 'requested'
                      check (status in ('requested', 'confirmed', 'declined', 'cancelled', 'completed', 'no_show')),
  patient_note        text check (char_length(patient_note) <= 500),
  practice_message    text check (char_length(practice_message) <= 500),  -- shown to the patient
  requested_by        uuid default auth.uid(),
  confirmed_by        uuid references public.profiles (id),
  confirmed_at        timestamptz,
  cancelled_by        uuid,
  cancelled_at        timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint appointment_window check (ends_at > starts_at)
);
create index appointments_time on public.appointments (starts_at) where status in ('requested', 'confirmed');
create index appointments_patient on public.appointments (patient_id, starts_at desc);

alter table public.appointments enable row level security;
revoke all on public.appointments from anon, authenticated;
grant select, insert, update on public.appointments to authenticated;
create policy "appointments: own" on public.appointments
  for select to authenticated using (patient_id in (select private.my_patient_ids()));
create policy "appointments: staff read" on public.appointments
  for select to authenticated using ((select private.is_staff()));
create policy "appointments: staff book" on public.appointments
  for insert to authenticated with check ((select private.is_staff()));
create policy "appointments: staff update" on public.appointments
  for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

-- Two live bookings may never overlap. The lock serialises every booking change.
create function private.check_appointment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('public.appointments'));
  if new.status in ('requested', 'confirmed') and exists (
    select 1 from public.appointments a
    where a.id <> new.id
      and a.status in ('requested', 'confirmed')
      and a.starts_at < new.ends_at and new.starts_at < a.ends_at
  ) then
    raise exception 'That time is no longer free' using errcode = '23P01';
  end if;
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    if new.status = 'confirmed' then
      new.confirmed_by := (select auth.uid());
      new.confirmed_at := now();
    elsif new.status in ('cancelled', 'declined') then
      new.cancelled_by := (select auth.uid());
      new.cancelled_at := now();
    end if;
  elsif tg_op = 'INSERT' and new.status = 'confirmed' then
    new.confirmed_by := (select auth.uid());
    new.confirmed_at := now();
  end if;
  return new;
end;
$$;
create trigger appointments_check before insert or update on public.appointments
  for each row execute function private.check_appointment();
create trigger appointments_frozen before update on public.appointments
  for each row execute function private.keep_columns('reference', 'patient_id', 'requested_by', 'created_at');
create trigger appointments_touch before update on public.appointments
  for each row execute function private.touch_updated_at();
create trigger appointments_audit after insert or update on public.appointments
  for each row execute function private.audit();

-- Free slots of one appointment type, from a day, for up to 60 days.
create function public.available_slots(p_type uuid, p_from date, p_days integer default 14)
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
  where s.starts_at > now() + interval '2 hours'
    and not exists (
      select 1 from public.appointments a
      where a.status in ('requested', 'confirmed') and a.starts_at < s.ends_at and s.starts_at < a.ends_at)
    and not exists (
      select 1 from public.availability_blocks b
      where b.starts_at < s.ends_at and s.starts_at < b.ends_at)
  order by s.starts_at
$$;

create function public.request_appointment(
  p_type uuid, p_starts_at timestamptz, p_note text default null, p_patient uuid default null
) returns public.appointments
language plpgsql security definer set search_path = '' as $$
declare
  patient uuid := p_patient;
  tz      text;
  slot    record;
  appt    public.appointments;
begin
  if patient is null then
    select min(x::text)::uuid into patient from private.my_patient_ids() x
    having count(*) = 1;
  end if;
  if patient is null or patient not in (select private.my_patient_ids()) then
    raise exception 'Your account is not linked to a patient file yet' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtext('public.appointments'));

  if (select count(*) from public.appointments
      where patient_id = patient and status in ('requested', 'confirmed') and starts_at > now()) >= 3 then
    raise exception 'You already have three bookings waiting. Cancel one, or message the practice.'
      using errcode = '23514';
  end if;

  select coalesce(p.timezone, 'Africa/Johannesburg') into tz from public.practice p;
  select * into slot
  from public.available_slots(p_type, (p_starts_at at time zone coalesce(tz, 'Africa/Johannesburg'))::date, 1) s
  where s.starts_at = p_starts_at;
  if not found then
    raise exception 'That time is no longer free' using errcode = '23P01';
  end if;

  insert into public.appointments (patient_id, appointment_type_id, starts_at, ends_at, patient_note)
  values (patient, p_type, slot.starts_at, slot.ends_at, nullif(trim(p_note), ''))
  returning * into appt;
  return appt;
end;
$$;

create function public.cancel_my_appointment(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.appointments set status = 'cancelled'
  where id = p_id
    and patient_id in (select private.my_patient_ids())
    and status in ('requested', 'confirmed')
    and starts_at > now();
  if not found then
    raise exception 'This booking cannot be cancelled in the app. Please phone the practice.'
      using errcode = '23514';
  end if;
end;
$$;

-- ------------------------------------------------------------- payments

create table public.payment_requests (
  id                 uuid primary key default gen_random_uuid(),
  reference          text not null unique default private.new_reference('PY'),
  patient_id         uuid not null references public.patients (id),
  appointment_id     uuid references public.appointments (id),
  description        text not null check (char_length(description) between 1 and 200),
  amount_cents       integer not null check (amount_cents between 100 and 10000000),
  currency           text not null default 'ZAR' check (currency = 'ZAR'),
  status             text not null default 'open'
                     check (status in ('open', 'pending', 'paid', 'cancelled', 'failed')),
  provider           text check (provider in ('paystack', 'desk')),
  provider_reference text unique,
  checkout_url       text,
  paid_at            timestamptz,
  due_at             timestamptz,
  created_by         uuid default auth.uid(),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index payment_requests_patient on public.payment_requests (patient_id, created_at desc);

alter table public.payment_requests enable row level security;
revoke all on public.payment_requests from anon, authenticated;
grant select, insert on public.payment_requests to authenticated;
grant update (status, provider, paid_at, due_at, description) on public.payment_requests to authenticated;
create policy "payments: own" on public.payment_requests
  for select to authenticated using (patient_id in (select private.my_patient_ids()));
create policy "payments: staff read" on public.payment_requests
  for select to authenticated using ((select private.is_staff()));
create policy "payments: staff raise" on public.payment_requests
  for insert to authenticated
  with check ((select private.is_staff()) and status = 'open' and provider is null and paid_at is null);
-- Staff can cancel a request, or record a payment taken at the desk.
create policy "payments: staff cancel or take at desk" on public.payment_requests
  for update to authenticated
  using ((select private.is_staff()) and status in ('open', 'failed'))
  with check (
    (select private.is_staff())
    and (status in ('open', 'cancelled') or (status = 'paid' and provider = 'desk'))
  );
create trigger payment_requests_frozen before update on public.payment_requests
  for each row execute function private.keep_columns('reference', 'patient_id', 'amount_cents', 'currency', 'created_by');
create trigger payment_requests_touch before update on public.payment_requests
  for each row execute function private.touch_updated_at();
create trigger payment_requests_audit after insert or update on public.payment_requests
  for each row execute function private.audit();

create function private.stamp_paid() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'paid' and old.status is distinct from 'paid' then
    new.paid_at := coalesce(new.paid_at, now());
  end if;
  return new;
end;
$$;
create trigger payment_requests_paid before update on public.payment_requests
  for each row execute function private.stamp_paid();

-- What the payment provider told us, written only by the webhook (service role).
create table public.payment_events (
  id                 bigint generated always as identity primary key,
  received_at        timestamptz not null default now(),
  provider           text not null,
  event              text not null,
  provider_reference text,
  payment_request_id uuid references public.payment_requests (id),
  amount_cents       integer,
  currency           text,
  outcome            text not null check (outcome in ('applied', 'ignored', 'mismatch', 'rejected'))
);
alter table public.payment_events enable row level security;
revoke all on public.payment_events from anon, authenticated;
grant select on public.payment_events to authenticated;
create policy "payment events: admin reads" on public.payment_events
  for select to authenticated using ((select private.is_admin()));

-- ------------------------------------------------------------ reminders

create table public.reminders (
  id           uuid primary key default gen_random_uuid(),
  patient_id   uuid not null references public.patients (id),
  kind         text not null check (kind in ('appointment', 'form', 'payment', 'document', 'general')),
  title        text not null check (char_length(title) between 1 and 120),
  body         text check (char_length(body) <= 500),
  due_at       timestamptz not null default now(),
  link         text check (link ~ '^/[A-Za-z0-9/_-]*$'),   -- a route inside the app, never a web address
  related_id   uuid,
  dismissed_at timestamptz,
  created_by   uuid default auth.uid(),
  created_at   timestamptz not null default now()
);
create index reminders_patient on public.reminders (patient_id, due_at) where dismissed_at is null;

alter table public.reminders enable row level security;
revoke all on public.reminders from anon, authenticated;
grant select, insert, update on public.reminders to authenticated;
create policy "reminders: own" on public.reminders
  for select to authenticated using (patient_id in (select private.my_patient_ids()));
create policy "reminders: staff read" on public.reminders
  for select to authenticated using ((select private.is_staff()));
create policy "reminders: staff add" on public.reminders
  for insert to authenticated with check ((select private.is_staff()));
create policy "reminders: staff update" on public.reminders
  for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create function public.dismiss_reminder(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.reminders set dismissed_at = now()
  where id = p_id and dismissed_at is null and patient_id in (select private.my_patient_ids());
end;
$$;

create function private.add_reminder(
  p_patient uuid, p_kind text, p_title text, p_body text, p_due timestamptz, p_link text, p_related uuid
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- One live reminder per item: a newer one replaces the old.
  update public.reminders set dismissed_at = now()
  where related_id = p_related and kind = p_kind and dismissed_at is null;
  insert into public.reminders (patient_id, kind, title, body, due_at, link, related_id)
  values (p_patient, p_kind, p_title, p_body, p_due, p_link, p_related);
end;
$$;

create function private.clear_reminders(p_related uuid) returns void
language sql security definer set search_path = '' as $$
  update public.reminders set dismissed_at = now() where related_id = p_related and dismissed_at is null
$$;

create function private.remind_appointment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  tz text := coalesce((select timezone from public.practice), 'Africa/Johannesburg');
begin
  if new.status = 'confirmed' and (tg_op = 'INSERT' or old.status is distinct from 'confirmed'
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
create trigger appointments_remind after insert or update on public.appointments
  for each row execute function private.remind_appointment();

create function private.remind_form() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and new.status = 'open' then
    perform private.add_reminder(
      new.patient_id, 'form', 'The practice asked you to fill in a form', null,
      now(), '/forms', new.id);
  elsif tg_op = 'UPDATE' and new.status <> 'open' and old.status = 'open' then
    perform private.clear_reminders(new.id);
  end if;
  return null;
end;
$$;
create trigger form_assignments_remind after insert or update on public.form_assignments
  for each row execute function private.remind_form();

create function private.remind_payment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and new.status = 'open' then
    perform private.add_reminder(
      new.patient_id, 'payment', 'You have an account to settle', null,
      now(), '/payments', new.id);
  elsif tg_op = 'UPDATE' and new.status in ('paid', 'cancelled') and old.status is distinct from new.status then
    perform private.clear_reminders(new.id);
  end if;
  return null;
end;
$$;
create trigger payment_requests_remind after insert or update on public.payment_requests
  for each row execute function private.remind_payment();

-- A sick note or prescription that is ready, and a document the practice released.
create function private.remind_issued() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status in ('signed', 'print_to_sign') and old.status = 'draft' then
    perform private.add_reminder(
      new.patient_id, 'document',
      case when tg_table_name = 'sick_notes' then 'Your sick note is ready' else 'Your prescription is ready' end,
      case when new.status = 'print_to_sign' then 'Collect the signed original at the practice.' end,
      now(), '/records', new.id);
  end if;
  return null;
end;
$$;
create trigger sick_notes_remind after update on public.sick_notes
  for each row execute function private.remind_issued();
create trigger prescriptions_remind after update on public.prescriptions
  for each row execute function private.remind_issued();

revoke execute on function public.available_slots(uuid, date, integer) from public, anon;
revoke execute on function public.request_appointment(uuid, timestamptz, text, uuid) from public, anon;
revoke execute on function public.cancel_my_appointment(uuid) from public, anon;
revoke execute on function public.dismiss_reminder(uuid) from public, anon;
grant execute on function public.available_slots(uuid, date, integer) to authenticated;
grant execute on function public.request_appointment(uuid, timestamptz, text, uuid) to authenticated;
grant execute on function public.cancel_my_appointment(uuid) to authenticated;
grant execute on function public.dismiss_reminder(uuid) to authenticated;
