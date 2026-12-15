// The faults a review of the whole app found (migration ...000800), each kept fixed here.
import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { TestDb, refused, type Person } from './harness.ts';

let t: TestDb;
let alice: Person & { patientId: string };
let reception: Person;
let admin: Person;
let doctor: Person;
let practitionerId: string;

before(async () => {
  t = await TestDb.create();
  alice = await t.linkedPatient('alice@example.com', { first_names: 'Alice', surname: 'Ash' });
  reception = await t.person('reception@example.com', 'staff');
  admin = await t.person('admin@example.com', 'admin');
  doctor = await t.person('doctor@example.com', 'doctor');
  practitionerId = (await t.sql<{ id: string }>(
    `insert into public.practitioners (profile_id, full_name, initials, surname, qualifications, hpcsa_number)
     values ($1, 'Dr Test', 'T', 'Doctor', 'MBChB', 'MP0000000') returning id`, [doctor.id])).rows[0]!.id;
});
after(() => t.close());

const result = async (who: Person, hold: boolean) => (await t.asMfa(who, (tx) => tx.query<{ id: string }>(
  `insert into public.documents (patient_id, direction, category, title, storage_path, mime_type, size_bytes, status, clinician_hold)
   values ($1, 'to_patient', 'result', 'MRI', 'practice/' || gen_random_uuid(), 'application/pdf', 10, 'available', $2) returning id`,
  [alice.patientId, hold]))).rows[0]!.id;

test('staff without their second step, and former staff, cannot read documents they once uploaded', async () => {
  const leaver = await t.person('leaver@example.com', 'staff');
  const doc = await result(leaver, false);
  const read = (tx: { query: (q: string, p: unknown[]) => Promise<{ rows: unknown[] }> }) =>
    tx.query('select id from public.documents where id = $1', [doc]);
  assert.equal((await t.asMfa(leaver, read)).rows.length, 1);
  assert.equal((await t.as(leaver, read)).rows.length, 0, 'password only');
  await t.sql(`update public.profiles set role = 'patient' where id = $1`, [leaver.id]);
  assert.equal((await t.asMfa(leaver, read)).rows.length, 0, 'no longer staff');
});

test('a result on hold does not show in the patient\'s access log until it is released, with a reminder', async () => {
  const doc = await result(reception, true);
  const log = () => t.as(alice, (tx) => tx.query('select id from public.audit_log where row_id = $1', [doc]));
  const reminders = () => t.as(alice, (tx) => tx.query('select id from public.reminders where related_id = $1 and dismissed_at is null', [doc]));
  assert.equal((await log()).rows.length, 0);
  assert.equal((await reminders()).rows.length, 0);
  await t.asMfa(reception, (tx) => tx.query('update public.documents set clinician_hold = false where id = $1', [doc]));
  assert.ok((await log()).rows.length > 0);
  assert.equal((await reminders()).rows.length, 1);
  await t.asMfa(reception, (tx) => tx.query(`update public.documents set voided_at = now(), void_reason = 'Wrong patient' where id = $1`, [doc]));
  assert.equal((await reminders()).rows.length, 0, 'withdrawn');
});

test('role and security changes are in the audit log, and the practice keeps an admin', async () => {
  const locum = await t.person('locum@example.com');
  await t.asMfa(admin, (tx) => tx.query(`update public.profiles set role = 'doctor' where id = $1`, [locum.id]));
  await t.asMfa(admin, (tx) => tx.query('update public.app_settings set require_staff_mfa = false'));
  await t.asMfa(admin, (tx) => tx.query('update public.app_settings set require_staff_mfa = true'));
  const { rows } = await t.asMfa(admin, (tx) => tx.query<{ changed_columns: string[] }>(
    `select changed_columns from public.audit_log where actor = $1 order by id`, [admin.id]));
  const all = rows.flatMap((r) => r.changed_columns ?? []);
  assert.ok(all.includes('role: patient > doctor'));
  assert.ok(all.includes('require_staff_mfa: true > false'));
  assert.match(await refused(t.asMfa(admin, (tx) => tx.query(`update public.profiles set role = 'staff' where id = $1`, [admin.id]))), /your own admin role/);
  assert.match(await refused(t.sql(`update public.profiles set role = 'staff' where id = $1`, [admin.id])), /at least one admin/);
});

test('a cancelled booking cannot be confirmed from a stale diary', async () => {
  const { rows } = await t.asMfa(reception, (tx) => tx.query<{ id: string }>(
    `insert into public.appointments (patient_id, appointment_type_id, starts_at, ends_at)
     select $1, id, now() + interval '3 days', now() + interval '3 days 30 minutes' from public.appointment_types limit 1 returning id`, [alice.patientId]));
  const id = rows[0]!.id;
  const set = (who: Person, status: string) => t.asMfa(who, (tx) => tx.query('update public.appointments set status = $2 where id = $1', [id, status]));
  await t.as(alice, (tx) => tx.query('select public.cancel_my_appointment($1)', [id]));
  assert.match(await refused(set(reception, 'confirmed')), /already cancelled/);
});

test('a payment left on the card page can be taken at the desk', async () => {
  const { rows } = await t.asMfa(reception, (tx) => tx.query<{ id: string }>(
    `insert into public.payment_requests (patient_id, description, amount_cents) values ($1, 'Visit', 95000) returning id`, [alice.patientId]));
  await t.asService((tx) => tx.query(`update public.payment_requests set status = 'pending', provider = 'paystack' where id = $1`, [rows[0]!.id]));
  const paid = await t.asMfa(reception, (tx) => tx.query(
    `update public.payment_requests set status = 'paid', provider = 'desk' where id = $1`, [rows[0]!.id]));
  assert.equal(paid.affectedRows, 1);
  await t.asService((tx) => tx.query(
    `insert into public.payment_events (provider, event, payment_request_id, outcome) values ('paystack', 'charge.success', $1, 'duplicate')`, [rows[0]!.id]));
});

const newScript = async () => (await t.asMfa(reception, (tx) => tx.query<{ id: string }>(
  'insert into public.prescriptions (patient_id, practitioner_id) values ($1, $2) returning id', [alice.patientId, practitionerId]))).rows[0]!.id;
const saveScript = (who: Person, id: string, item: Record<string, unknown>) => t.asMfa(who, async (tx) => (await tx.query<{ v: string }>(
  'select public.save_prescription_draft($1, $2, $3)::text as v',
  [id, JSON.stringify({ practitioner_id: practitionerId }), JSON.stringify([{ medicine: 'M', quantity: '30', directions: 'Daily', ...item }])])).rows[0]!.v);
const issue = (id: string, version: string) => t.asMfa(doctor, (tx) => tx.query('select public.issue_prescription($1, $2::timestamptz)', [id, version]));

test('the doctor issues exactly the draft they saved, or nothing', async () => {
  const id = await newScript();
  const mine = await saveScript(doctor, id, { medicine: 'Mine' });
  const theirs = await saveScript(reception, id, { medicine: 'Theirs' });
  assert.match(await refused(issue(id, mine)), /Someone changed this prescription/);
  await issue(id, theirs);
  const { rows } = await t.sql<{ m: string }>(`select snapshot #>> '{items,0,medicine}' as m from public.prescriptions where id = $1`, [id]);
  assert.equal(rows[0]!.m, 'Theirs');
  assert.match(await refused(saveScript(reception, id, {})), /no longer a draft/);
  assert.match(await refused(t.asMfa(doctor, (tx) => tx.query('select public.issue_prescription($1)', [id]))), /permission denied/);
});

test('a Schedule 6 medicine cannot have repeats', async () => {
  const id = await newScript();
  const version = await saveScript(doctor, id, { schedule: 6, quantity_words: 'thirty', repeats: 2 });
  assert.match(await refused(issue(id, version)), /cannot be repeated/);
});

test('a draft can be thrown away, an issued document cannot, and the log remembers', async () => {
  const id = await newScript();
  await saveScript(reception, id, {});
  assert.match(await refused(t.as(alice, (tx) => tx.query(`select public.discard_draft('prescription', $1)`, [id]))), /Not allowed/);
  await t.asMfa(reception, (tx) => tx.query(`select public.discard_draft('prescription', $1)`, [id]));
  const { rows } = await t.sql(`select id from public.audit_log where row_id = $1 and action = 'delete'`, [id]);
  assert.equal(rows.length, 1);
  const issued = await newScript();
  await issue(issued, await saveScript(doctor, issued, {}));
  assert.match(await refused(t.asMfa(reception, (tx) => tx.query(`select public.discard_draft('prescription', $1)`, [issued]))), /Only a draft/);
});

test('staff undo a wrong link, and the account sees nothing from then on', async () => {
  const bob = await t.linkedPatient('bob@example.com');
  assert.match(await refused(t.as(bob, (tx) => tx.query('select * from public.unlink_account($1)', [bob.patientId]))), /Not allowed/);
  await t.asMfa(reception, (tx) => tx.query('select * from public.unlink_account($1)', [bob.patientId]));
  const { rows } = await t.as(bob, (tx) => tx.query('select id from public.patients'));
  assert.equal(rows.length, 0);
});

test('a conversation starts together with its first message, or not at all', async () => {
  const start = (patient: string, body: string) => t.as(alice, (tx) => tx.query<{ id: string }>(
    `select public.start_thread($1, 'Question', 'admin', $2) as id`, [patient, body]));
  await refused(start(alice.patientId, ''));
  const other = await t.linkedPatient('dan@example.com');
  await refused(start(other.patientId, 'Hello'));
  const none = await t.sql('select id from public.message_threads');
  assert.equal(none.rows.length, 0);
  const { rows } = await start(alice.patientId, 'Hello');
  const messages = await t.as(alice, (tx) => tx.query('select id from public.messages where thread_id = $1', [rows[0]!.id]));
  assert.equal(messages.rows.length, 1);
});

test('the server checks required answers and the signature method', async () => {
  const tpl = (slug: string) => t.sql<{ id: string }>(`select id from public.form_templates where slug = $1 limit 1`, [slug]).then((r) => r.rows[0]!.id);
  const callBack = await tpl('call-back');
  const send = (template: string, answers: object, extra = '') => t.as(alice, (tx) => tx.query<{ signature_method: string }>(
    `insert into public.form_submissions (template_id, answers, signed_name, signature_method) values ($1, $2, 'Alice Ash', $3) returning signature_method`,
    [template, JSON.stringify(answers), extra]));
  assert.match(await refused(send(callBack, { name: 'A', phone: '0720000000', consent: false })), /required question/);
  const intake = { surname: 'Ash', email: 'a@example.com', mobile: '0720000000', acceptTerms: true, sendConsent: true };
  const { rows } = await send(await tpl('pre-consultation'), intake, 'advanced_electronic');
  assert.equal(rows[0]!.signature_method, 'typed_name');
});
