import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { TestDb, refused, type Person } from './harness.ts';

let t: TestDb;
let alice: Person & { patientId: string };
let bob: Person & { patientId: string };
let reception: Person;
let admin: Person;

before(async () => {
  t = await TestDb.create();
  alice = await t.linkedPatient('alice@example.com', { first_names: 'Alice', surname: 'Ash' });
  bob = await t.linkedPatient('bob@example.com', { first_names: 'Bob', surname: 'Birch' });
  reception = await t.person('reception@example.com', 'staff');
  admin = await t.person('admin@example.com', 'admin');
});
after(() => t.close());

test('sign-up makes a patient profile, whatever role the sign-up data claims', async () => {
  const p = await t.person('newcomer@example.com');
  const { rows } = await t.sql<{ role: string; full_name: string }>(
    'select role, full_name from public.profiles where id = $1', [p.id]);
  assert.equal(rows[0]!.role, 'patient');
  assert.equal(rows[0]!.full_name, 'newcomer');
});

test('a patient reads only their own profile and cannot change their role', async () => {
  const profiles = await t.as(alice, (tx) => tx.query('select id from public.profiles'));
  assert.deepEqual(profiles.rows, [{ id: alice.id }]);
  const updated = await t.as(alice, (tx) =>
    tx.query(`update public.profiles set role = 'admin' where id = $1`, [alice.id]));
  assert.equal(updated.affectedRows ?? 0, 0);
});

test('a patient sees only their own patient file', async () => {
  const { rows } = await t.as(alice, (tx) => tx.query<{ id: string }>('select id from public.patients'));
  assert.deepEqual(rows.map((r) => r.id), [alice.patientId]);
});

test('anon sees nothing but the app settings', async () => {
  const patients = await refused(t.as('anon', (tx) => tx.query('select * from public.patients')));
  assert.match(patients, /permission denied/);
  const settings = await t.as('anon', (tx) => tx.query('select min_app_version from public.app_settings'));
  assert.equal(settings.rows.length, 1);
});

test('staff see nothing clinical until they pass MFA', async () => {
  const without = await t.as(reception, (tx) => tx.query('select id from public.patients'));
  assert.equal(without.rows.length, 0);
  const withMfa = await t.asMfa(reception, (tx) => tx.query('select id from public.patients'));
  assert.ok(withMfa.rows.length >= 2);
});

test('only an admin changes roles, and only with MFA', async () => {
  const p = await t.person('promote@example.com');
  const noMfa = await t.as(admin, (tx) =>
    tx.query(`update public.profiles set role = 'staff' where id = $1`, [p.id]));
  assert.equal(noMfa.affectedRows ?? 0, 0);
  const byStaff = await t.asMfa(reception, (tx) =>
    tx.query(`update public.profiles set role = 'staff' where id = $1`, [p.id]));
  assert.equal(byStaff.affectedRows ?? 0, 0);
  const byAdmin = await t.asMfa(admin, (tx) =>
    tx.query(`update public.profiles set role = 'staff' where id = $1`, [p.id]));
  assert.equal(byAdmin.affectedRows, 1);
});

test('a patient corrects their own contact details but not someone else\'s', async () => {
  await t.as(alice, (tx) => tx.query(
    `select public.update_my_details($1, '{"mobile": "0820000000"}'::jsonb)`, [alice.patientId]));
  const { rows } = await t.sql<{ mobile: string }>('select mobile from public.patients where id = $1', [alice.patientId]);
  assert.equal(rows[0]!.mobile, '0820000000');
  const msg = await refused(t.as(alice, (tx) => tx.query(
    `select public.update_my_details($1, '{"mobile": "0820000001"}'::jsonb)`, [bob.patientId])));
  assert.match(msg, /Not your patient file/);
});

test('a new account is linked to a patient file by staff, and brings its earlier forms along', async () => {
  const carol = await t.person('carol@example.com');
  const { rows: tpl } = await t.sql<{ id: string }>(`select id from public.form_templates where slug = 'call-back'`);
  await t.as(carol, (tx) => tx.query(
    `insert into public.form_submissions (template_id, answers) values ($1, '{"name": "Carol", "phone": "0720000000", "consent": true}'::jsonb)`, [tpl[0]!.id]));
  await t.as(carol, (tx) => tx.query(
    `insert into public.account_link_requests (first_names, surname, id_number) values ('Carol', 'Cedar', '9001015009086')`));
  const seenBefore = await t.as(carol, (tx) => tx.query('select id from public.patients'));
  assert.equal(seenBefore.rows.length, 0);

  const { rows: req } = await t.sql<{ id: string }>(
    'select id from public.account_link_requests where user_id = $1', [carol.id]);
  const forged = await refused(t.as(carol, (tx) => tx.query('select public.link_account($1)', [req[0]!.id])));
  assert.match(forged, /Not allowed/);

  const linked = await t.asMfa(reception, (tx) =>
    tx.query<{ link_account: string }>('select public.link_account($1)', [req[0]!.id]));
  const patientId = linked.rows[0]!.link_account;
  const mine = await t.as(carol, (tx) => tx.query<{ id: string }>('select id from public.patients'));
  assert.deepEqual(mine.rows.map((r) => r.id), [patientId]);
  const subs = await t.sql<{ patient_id: string }>(
    'select patient_id from public.form_submissions where submitted_by = $1', [carol.id]);
  assert.equal(subs.rows[0]!.patient_id, patientId);
});

test('the audit log names the columns that changed, never their values', async () => {
  await t.asMfa(reception, (tx) => tx.query(
    `update public.patients set medical_aid_number = 'SECRET-123' where id = $1`, [bob.patientId]));
  const { rows } = await t.as(bob, (tx) => tx.query<{ changed_columns: string[]; action: string }>(
    `select action, changed_columns from public.audit_log where table_name = 'patients' and action = 'update'`));
  assert.ok(rows.some((r) => r.changed_columns.includes('medical_aid_number')));
  const dump = JSON.stringify(await t.sql('select * from public.audit_log'));
  assert.ok(!dump.includes('SECRET-123'));
  const others = await t.as(alice, (tx) => tx.query(
    'select 1 from public.audit_log where patient_id = $1', [bob.patientId]));
  assert.equal(others.rows.length, 0);
});

test('nobody can write to the audit log directly', async () => {
  const msg = await refused(t.asMfa(admin, (tx) => tx.query(
    `insert into public.audit_log (action, table_name) values ('view', 'x')`)));
  assert.match(msg, /permission denied/);
});

test('consents and data requests belong to the person who made them', async () => {
  await t.as(alice, (tx) => tx.query(
    `insert into public.consents (kind, version, granted) values ('privacy_notice', '2026-12', true)`));
  const forged = await refused(t.as(alice, (tx) => tx.query(
    `insert into public.consents (user_id, kind, version, granted) values ($1, 'privacy_notice', '2026-12', true)`,
    [bob.id])));
  assert.match(forged, /row-level security/);
  await t.as(alice, (tx) => tx.query(
    `insert into public.data_requests (kind, patient_id, details) values ('access', $1, 'A copy of my file')`,
    [alice.patientId]));
  const theirs = await refused(t.as(alice, (tx) => tx.query(
    `insert into public.data_requests (kind, patient_id) values ('access', $1)`, [bob.patientId])));
  assert.match(theirs, /row-level security/);
});
