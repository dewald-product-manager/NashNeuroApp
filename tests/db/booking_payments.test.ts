import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { TestDb, refused, type Person } from './harness.ts';

let t: TestDb;
let alice: Person & { patientId: string };
let bob: Person & { patientId: string };
let unlinked: Person;
let reception: Person;
let followUp: string;

before(async () => {
  t = await TestDb.create();
  alice = await t.linkedPatient('alice@example.com');
  bob = await t.linkedPatient('bob@example.com');
  unlinked = await t.person('new@example.com');
  reception = await t.person('reception@example.com', 'staff');
  // Consulting hours every day 08:00-12:00, so the tests do not depend on today's weekday.
  for (let d = 0; d < 7; d++) {
    await t.sql(`insert into public.availability (weekday, start_time, end_time) values ($1, '08:00', '12:00')`, [d]);
  }
  followUp = (await t.sql<{ id: string }>(
    `select id from public.appointment_types where name = 'Follow-up consultation'`)).rows[0]!.id;
});
after(() => t.close());

const slots = (who: Person) => t.as(who, (tx) => tx.query<{ starts_at: Date; ends_at: Date }>(
  `select * from public.available_slots($1, current_date + 1, 3)`, [followUp]));

test('free slots follow the consulting hours in the practice\'s time zone', async () => {
  const { rows } = await slots(alice);
  assert.equal(rows.length, 3 * 16, '4 hours of 15-minute slots on 3 days');
  const first = rows[0]!.starts_at;
  const local = new Intl.DateTimeFormat('en-ZA', {
    timeZone: 'Africa/Johannesburg', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(first);
  assert.equal(local, '08:00');
});

test('a patient asks for a slot; it is then taken for everyone', async () => {
  const { rows } = await slots(alice);
  const slot = rows[0]!.starts_at;
  const booked = await t.as(alice, (tx) => tx.query<{ status: string; patient_id: string }>(
    'select status, patient_id from public.request_appointment($1, $2, $3)', [followUp, slot, 'Leg still sore']));
  assert.deepEqual(booked.rows[0], { status: 'requested', patient_id: alice.patientId });
  const again = await refused(t.as(bob, (tx) => tx.query(
    'select public.request_appointment($1, $2)', [followUp, slot])));
  assert.match(again, /no longer free/);
  const { rows: left } = await slots(bob);
  assert.ok(!left.some((s) => s.starts_at.getTime() === slot.getTime()));
});

test('a patient cannot book an invented time or write to the diary directly', async () => {
  const odd = await refused(t.as(alice, (tx) => tx.query(
    `select public.request_appointment($1, (current_date + 1)::timestamp + interval '8 hours 7 minutes')`, [followUp])));
  assert.match(odd, /no longer free/);
  const direct = await refused(t.as(alice, (tx) => tx.query(
    `insert into public.appointments (patient_id, appointment_type_id, starts_at, ends_at, status)
     values ($1, $2, now() + interval '2 days', now() + interval '2 days 15 minutes', 'confirmed')`,
    [alice.patientId, followUp])));
  assert.match(direct, /row-level security/);
});

test('an account not yet linked to a file cannot book', async () => {
  const { rows } = await slots(unlinked);
  const msg = await refused(t.as(unlinked, (tx) => tx.query(
    'select public.request_appointment($1, $2)', [followUp, rows[5]!.starts_at])));
  assert.match(msg, /not linked/);
});

test('at most three open bookings per patient', async () => {
  const { rows } = await slots(bob);
  for (const s of rows.slice(10, 13)) {
    await t.as(bob, (tx) => tx.query('select public.request_appointment($1, $2)', [followUp, s.starts_at]));
  }
  const fourth = await refused(t.as(bob, (tx) => tx.query(
    'select public.request_appointment($1, $2)', [followUp, rows[20]!.starts_at])));
  assert.match(fourth, /three bookings/);
});

test('confirming a booking creates a reminder; cancelling clears it', async () => {
  const { rows } = await t.as(alice, (tx) => tx.query<{ id: string }>('select id from public.appointments'));
  const id = rows[0]!.id;
  await t.asMfa(reception, (tx) => tx.query(`update public.appointments set status = 'confirmed' where id = $1`, [id]));
  const confirmed = await t.sql<{ confirmed_by: string }>('select confirmed_by from public.appointments where id = $1', [id]);
  assert.equal(confirmed.rows[0]!.confirmed_by, reception.id);
  const live = await t.as(alice, (tx) => tx.query<{ body: string }>(
    `select body from public.reminders where related_id = $1 and dismissed_at is null`, [id]));
  assert.equal(live.rows.length, 1);
  assert.match(live.rows[0]!.body, /at 08:00$/);

  assert.match(await refused(t.as(bob, (tx) => tx.query('select public.cancel_my_appointment($1)', [id]))),
    /cannot be cancelled/);
  await t.as(alice, (tx) => tx.query('select public.cancel_my_appointment($1)', [id]));
  const gone = await t.as(alice, (tx) => tx.query(
    `select id from public.reminders where related_id = $1 and dismissed_at is null`, [id]));
  assert.equal(gone.rows.length, 0);
});

test('staff cannot double-book the doctor either', async () => {
  const { rows } = await slots(reception);
  const taken = await t.sql<{ starts_at: Date; ends_at: Date }>(
    `select starts_at, ends_at from public.appointments where status = 'requested' limit 1`);
  const clash = await refused(t.asMfa(reception, (tx) => tx.query(
    `insert into public.appointments (patient_id, appointment_type_id, starts_at, ends_at, status)
     values ($1, $2, $3, $4, 'confirmed')`,
    [alice.patientId, followUp, taken.rows[0]!.starts_at, taken.rows[0]!.ends_at])));
  assert.match(clash, /no longer free/);
  assert.ok(rows.length > 0);
});

test('a blocked day offers no slots', async () => {
  await t.asMfa(reception, (tx) => tx.query(
    `insert into public.availability_blocks (starts_at, ends_at, reason)
     values ((current_date + 1)::timestamp at time zone 'Africa/Johannesburg',
             (current_date + 2)::timestamp at time zone 'Africa/Johannesburg', 'Theatre')`));
  const { rows } = await t.as(alice, (tx) => tx.query(
    `select * from public.available_slots($1, current_date + 1, 1)`, [followUp]));
  assert.equal(rows.length, 0);
});

// --------------------------------------------------------------- payments

test('payment requests: the patient sees theirs but can never mark one paid', async () => {
  const { rows } = await t.asMfa(reception, (tx) => tx.query<{ id: string; reference: string }>(
    `insert into public.payment_requests (patient_id, description, amount_cents)
     values ($1, 'Consultation 12 December', 95000) returning id, reference`, [alice.patientId]));
  const id = rows[0]!.id;
  assert.match(rows[0]!.reference, /^PY-/);
  const mine = await t.as(alice, (tx) => tx.query('select amount_cents from public.payment_requests'));
  assert.deepEqual(mine.rows, [{ amount_cents: 95000 }]);
  const theirs = await t.as(bob, (tx) => tx.query('select id from public.payment_requests'));
  assert.equal(theirs.rows.length, 0);
  const paid = await t.as(alice, (tx) => tx.query(
    `update public.payment_requests set status = 'paid' where id = $1`, [id]));
  assert.equal(paid.affectedRows ?? 0, 0);
  const still = await t.sql<{ status: string }>('select status from public.payment_requests where id = $1', [id]);
  assert.equal(still.rows[0]!.status, 'open');
  const reminder = await t.as(alice, (tx) => tx.query(`select id from public.reminders where related_id = $1`, [id]));
  assert.equal(reminder.rows.length, 1);
});

test('staff can take a payment at the desk, but cannot change the amount', async () => {
  const { rows } = await t.sql<{ id: string }>('select id from public.payment_requests limit 1');
  const id = rows[0]!.id;
  const amount = await refused(t.asMfa(reception, (tx) => tx.query(
    `update public.payment_requests set amount_cents = 100 where id = $1`, [id])));
  assert.match(amount, /permission denied/);
  const online = await refused(t.asMfa(reception, (tx) => tx.query(
    `update public.payment_requests set status = 'paid', provider = 'paystack' where id = $1`, [id])));
  assert.match(online, /row-level security/);
  await t.asMfa(reception, (tx) => tx.query(
    `update public.payment_requests set status = 'paid', provider = 'desk' where id = $1`, [id]));
  const after = await t.sql<{ paid_at: Date | null }>('select paid_at from public.payment_requests where id = $1', [id]);
  assert.ok(after.rows[0]!.paid_at);
  const reminder = await t.sql(`select id from public.reminders where related_id = $1 and dismissed_at is null`, [id]);
  assert.equal(reminder.rows.length, 0);
});

test('the payment webhook (service role) records a provider payment', async () => {
  const { rows } = await t.asMfa(reception, (tx) => tx.query<{ id: string }>(
    `insert into public.payment_requests (patient_id, description, amount_cents) values ($1, 'X-ray review', 50000) returning id`,
    [bob.patientId]));
  await t.asService(async (tx) => {
    await tx.query(
      `update public.payment_requests set status = 'paid', provider = 'paystack', provider_reference = 'ps_123' where id = $1`,
      [rows[0]!.id]);
    await tx.query(
      `insert into public.payment_events (provider, event, provider_reference, payment_request_id, amount_cents, currency, outcome)
       values ('paystack', 'charge.success', 'ps_123', $1, 50000, 'ZAR', 'applied')`, [rows[0]!.id]);
  });
  const mine = await t.as(bob, (tx) => tx.query<{ status: string }>('select status from public.payment_requests'));
  assert.deepEqual(mine.rows, [{ status: 'paid' }]);
  const events = await t.as(bob, (tx) => tx.query('select id from public.payment_events'));
  assert.equal(events.rows.length, 0, 'patients never see the provider log');
});

test('a patient dismisses only their own reminders', async () => {
  const { rows } = await t.sql<{ id: string }>(
    'select id from public.reminders where patient_id = $1 and dismissed_at is null limit 1', [bob.patientId]);
  if (rows.length === 0) {
    await t.sql(`insert into public.reminders (patient_id, kind, title) values ($1, 'general', 'Hello')`, [bob.patientId]);
  }
  const target = (await t.sql<{ id: string }>(
    'select id from public.reminders where patient_id = $1 and dismissed_at is null limit 1', [bob.patientId])).rows[0]!.id;
  await t.as(alice, (tx) => tx.query('select public.dismiss_reminder($1)', [target]));
  let check = await t.sql<{ dismissed_at: Date | null }>('select dismissed_at from public.reminders where id = $1', [target]);
  assert.equal(check.rows[0]!.dismissed_at, null);
  await t.as(bob, (tx) => tx.query('select public.dismiss_reminder($1)', [target]));
  check = await t.sql('select dismissed_at from public.reminders where id = $1', [target]);
  assert.ok(check.rows[0]!.dismissed_at);
});

test('reminder links stay inside the app', async () => {
  const msg = await refused(t.asMfa(reception, (tx) => tx.query(
    `insert into public.reminders (patient_id, kind, title, link) values ($1, 'general', 'Hi', 'https://evil.example')`,
    [bob.patientId])));
  assert.match(msg, /reminders_link_check/);
});
