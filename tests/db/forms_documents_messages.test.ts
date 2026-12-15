import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { TestDb, refused, type Person } from './harness.ts';

let t: TestDb;
let alice: Person & { patientId: string };
let bob: Person & { patientId: string };
let reception: Person;
let admin: Person;

const templateId = async (slug: string) =>
  (await t.sql<{ id: string }>('select id from public.form_templates where slug = $1', [slug])).rows[0]!.id;

before(async () => {
  t = await TestDb.create();
  alice = await t.linkedPatient('alice@example.com');
  bob = await t.linkedPatient('bob@example.com');
  reception = await t.person('reception@example.com', 'staff');
  admin = await t.person('admin@example.com', 'admin');
});
after(() => t.close());

// ------------------------------------------------------------------ forms

test('the website forms are seeded as templates', async () => {
  const { rows } = await t.sql<{ slug: string }>('select slug from public.form_templates order by slug');
  assert.deepEqual(rows.map((r) => r.slug), ['call-back', 'enquiry', 'pain-score', 'pre-consultation', 'pre-consultation']);
});

test('a signed form needs a signature; the server sets the reference, time and hash', async () => {
  const tpl = await templateId('pre-consultation');
  const unsigned = await refused(t.as(alice, (tx) => tx.query(
    `insert into public.form_submissions (template_id, answers) values ($1, '{"surname": "Ash"}'::jsonb)`, [tpl])));
  assert.match(unsigned, /must be signed/);

  const { rows } = await t.as(alice, (tx) => tx.query<{
    reference: string; patient_id: string; signed_at: string | null; content_sha256: string; status: string;
  }>(
    `insert into public.form_submissions (template_id, answers, signed_name, reference, status)
     values ($1, '{"surname": "Ash", "email": "a@example.com", "mobile": "0720000000", "acceptTerms": true, "sendConsent": true}'::jsonb, 'Alice Ash', 'FAKE-REF', 'filed')
     returning reference, patient_id, signed_at, content_sha256, status`, [tpl]));
  const sub = rows[0]!;
  assert.match(sub.reference, /^NNS-[0-9A-F]{10}$/);
  assert.equal(sub.patient_id, alice.patientId);
  assert.equal(sub.status, 'submitted');
  assert.ok(sub.signed_at);
  assert.match(sub.content_sha256, /^[0-9a-f]{64}$/);
});

test('a sent form cannot be changed, even by staff', async () => {
  const tpl = await templateId('call-back');
  const { rows } = await t.as(alice, (tx) => tx.query<{ id: string }>(
    `insert into public.form_submissions (template_id, answers) values ($1, '{"name": "Alice", "phone": "0720000000", "consent": true}'::jsonb) returning id`, [tpl]));
  const id = rows[0]!.id;
  const own = await t.as(alice, (tx) => tx.query(
    `update public.form_submissions set answers = '{"name": "Mallory"}'::jsonb where id = $1`, [id]));
  assert.equal(own.affectedRows ?? 0, 0);
  const staff = await refused(t.asMfa(reception, (tx) => tx.query(
    `update public.form_submissions set answers = '{"name": "Mallory"}'::jsonb where id = $1`, [id])));
  assert.match(staff, /cannot be changed/);
  const reviewed = await t.asMfa(reception, (tx) => tx.query(
    `update public.form_submissions set status = 'reviewed', reviewed_by = $2, reviewed_at = now() where id = $1`,
    [id, reception.id]));
  assert.equal(reviewed.affectedRows, 1);
});

test('patients cannot see each other\'s forms', async () => {
  const { rows } = await t.as(bob, (tx) => tx.query('select id from public.form_submissions'));
  assert.equal(rows.length, 0);
});

test('the pain score is added up on the server', async () => {
  const tpl = await templateId('pain-score');
  const { rows } = await t.as(alice, (tx) => tx.query<{ score: string }>(
    `insert into public.form_submissions (template_id, answers, score)
     values ($1, '{"pain_now": 7, "pain_worst_week": 9}'::jsonb, 0) returning score`, [tpl]));
  assert.equal(Number(rows[0]!.score), 7);
});

test('sending an assigned form completes the request and clears its reminder', async () => {
  await t.asMfa(reception, (tx) => tx.query(
    `insert into public.form_assignments (patient_id, template_slug) values ($1, 'pain-score')`, [bob.patientId]));
  const reminders = await t.as(bob, (tx) => tx.query(
    `select id from public.reminders where kind = 'form' and dismissed_at is null`));
  assert.equal(reminders.rows.length, 1);
  const tpl = await templateId('pain-score');
  await t.as(bob, (tx) => tx.query(
    `insert into public.form_submissions (template_id, answers) values ($1, '{"pain_now": 3}'::jsonb)`, [tpl]));
  const { rows } = await t.as(bob, (tx) => tx.query<{ status: string }>('select status from public.form_assignments'));
  assert.deepEqual(rows, [{ status: 'done' }]);
  const after = await t.as(bob, (tx) => tx.query(
    `select id from public.reminders where kind = 'form' and dismissed_at is null`));
  assert.equal(after.rows.length, 0);
});

test('a published template is frozen; only an admin publishes', async () => {
  const tpl = await templateId('enquiry');
  const frozen = await refused(t.asMfa(admin, (tx) => tx.query(
    `update public.form_templates set title = 'Changed' where id = $1`, [tpl])));
  assert.match(frozen, /cannot be changed/);
  const off = await t.asMfa(admin, (tx) => tx.query(
    `update public.form_templates set active = false where id = $1`, [tpl]));
  assert.equal(off.affectedRows, 1);
  const byStaff = await refused(t.asMfa(reception, (tx) => tx.query(
    `insert into public.form_templates (slug, version, kind, title, schema) values ('x', 1, 'general', 'X', '{"sections": []}')`)));
  assert.match(byStaff, /row-level security/);
});

// -------------------------------------------------------------- documents

test('a patient uploads only into their own folder, and it waits in quarantine', async () => {
  const path = `uploads/${alice.id}/mri.pdf`;
  await t.as(alice, async (tx) => {
    await tx.query(`insert into storage.objects (bucket_id, name) values ('patient-files', $1)`, [path]);
    await tx.query(
      `insert into public.documents (patient_id, direction, category, title, storage_path, mime_type, size_bytes)
       values ($1, 'from_patient', 'imaging', 'MRI report', $2, 'application/pdf', 1000)`, [alice.patientId, path]);
  });
  const elsewhere = await refused(t.as(alice, (tx) => tx.query(
    `insert into storage.objects (bucket_id, name) values ('patient-files', $1)`, [`uploads/${bob.id}/x.pdf`])));
  assert.match(elsewhere, /row-level security/);
  const released = await refused(t.as(alice, (tx) => tx.query(
    `insert into public.documents (direction, category, title, storage_path, mime_type, size_bytes, status)
     values ('from_patient', 'other', 'x', $1, 'application/pdf', 10, 'available')`, [`uploads/${alice.id}/y.pdf`])));
  assert.match(released, /row-level security/);
});

test('a file can be read only by whoever can see its document', async () => {
  const path = `uploads/${alice.id}/mri.pdf`;
  const mine = await t.as(alice, (tx) => tx.query('select name from storage.objects'));
  assert.deepEqual(mine.rows, [{ name: path }]);
  const theirs = await t.as(bob, (tx) => tx.query('select name from storage.objects'));
  assert.equal(theirs.rows.length, 0);
  const staff = await t.asMfa(reception, (tx) => tx.query('select name from storage.objects'));
  assert.equal(staff.rows.length, 1);
});

test('a practice document reaches the patient only once released and not on hold', async () => {
  const path = `practice/${bob.patientId}/letter.pdf`;
  const { rows } = await t.asMfa(reception, async (tx) => {
    await tx.query(`insert into storage.objects (bucket_id, name) values ('patient-files', $1)`, [path]);
    return tx.query<{ id: string }>(
      `insert into public.documents (patient_id, direction, category, title, storage_path, mime_type, size_bytes, clinician_hold)
       values ($1, 'to_patient', 'result', 'Blood results', $2, 'application/pdf', 500, true) returning id`,
      [bob.patientId, path]);
  });
  const id = rows[0]!.id;
  const seen = async () => (await t.as(bob, (tx) => tx.query('select id from public.documents'))).rows.length;
  assert.equal(await seen(), 0);
  await t.asMfa(reception, (tx) => tx.query(
    `update public.documents set status = 'available' where id = $1`, [id]));
  assert.equal(await seen(), 0, 'still on clinician hold');
  await t.asMfa(reception, (tx) => tx.query(
    `update public.documents set clinician_hold = false where id = $1`, [id]));
  assert.equal(await seen(), 1);
  const file = await t.as(bob, (tx) => tx.query('select name from storage.objects'));
  assert.deepEqual(file.rows, [{ name: path }]);
});

// --------------------------------------------------------------- messages

test('secure messaging: each side sees only its own threads, and the server sets who sent it', async () => {
  const { rows } = await t.as(alice, (tx) => tx.query<{ id: string }>(
    `insert into public.message_threads (patient_id, subject) values ($1, 'Question about my scan') returning id`,
    [alice.patientId]));
  const thread = rows[0]!.id;
  await t.as(alice, (tx) => tx.query(
    `insert into public.messages (thread_id, body, from_practice) values ($1, 'Hello doctor', true)`, [thread]));
  const msg = await t.sql<{ from_practice: boolean; patient_id: string }>(
    'select from_practice, patient_id from public.messages where thread_id = $1', [thread]);
  assert.equal(msg.rows[0]!.from_practice, false);
  assert.equal(msg.rows[0]!.patient_id, alice.patientId);

  const intruder = await refused(t.as(bob, (tx) => tx.query(
    `insert into public.messages (thread_id, body) values ($1, 'Hi')`, [thread])));
  assert.match(intruder, /row-level security/);
  const peek = await t.as(bob, (tx) => tx.query('select id from public.messages'));
  assert.equal(peek.rows.length, 0);

  await t.asMfa(reception, (tx) => tx.query(
    `insert into public.messages (thread_id, body) values ($1, 'We will call you')`, [thread]));
  await t.as(alice, (tx) => tx.query('select public.mark_thread_read($1)', [thread]));
  const read = await t.sql<{ n: number }>(
    `select count(*)::int as n from public.messages where thread_id = $1 and from_practice and read_by_patient_at is not null`,
    [thread]);
  assert.equal(read.rows[0]!.n, 1);
  const noEdit = await refused(t.as(alice, (tx) => tx.query(`update public.messages set body = 'x'`)));
  assert.match(noEdit, /permission denied/);
});

test('a closed thread takes no new patient messages', async () => {
  const { rows } = await t.as(bob, (tx) => tx.query<{ id: string }>(
    `insert into public.message_threads (patient_id, subject) values ($1, 'Parking') returning id`, [bob.patientId]));
  await t.asMfa(reception, (tx) => tx.query(`update public.message_threads set status = 'closed' where id = $1`, [rows[0]!.id]));
  const msg = await refused(t.as(bob, (tx) => tx.query(
    `insert into public.messages (thread_id, body) values ($1, 'Still there?')`, [rows[0]!.id])));
  assert.match(msg, /row-level security/);
});
