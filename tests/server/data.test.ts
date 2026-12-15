import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { schemaText } from '../../server/scripts/schema.ts';
import { handle } from '../../server/src/app.ts';
import { PASSWORD, TestServer } from './harness.ts';

let t: TestServer;
let anna: Awaited<ReturnType<TestServer['patient']>>;
let ben: Awaited<ReturnType<TestServer['patient']>>;
let staff: Awaited<ReturnType<TestServer['member']>>;
before(async () => {
  t = await TestServer.create();
  anna = await t.patient('anna@example.test');
  ben = await t.patient('ben@example.test');
  staff = await t.member('staff@example.test', 'staff');
});
after(() => t.close());

const eq = (column: string, value: unknown) => ({ op: 'eq', column, value });

test('the list of tables and functions is the one the migrations make', async () => {
  const file = readFileSync(join(import.meta.dirname, '../../server/src/schema.gen.ts'), 'utf8').replaceAll('\r\n', '\n');
  assert.equal(file, await schemaText(), 'run: npm run db:schema');
});

test('the login the server uses can do nothing by itself, and no role skips the rules', async () => {
  const rows = await t.sql(`select rolname, rolsuper, rolbypassrls, rolinherit, rolcreaterole from pg_roles
    where rolname in ('nns_api', 'anon', 'authenticated', 'service_role', 'auth_service')`);
  assert.equal(rows.length, 5);
  for (const r of rows) assert.deepEqual([r.rolsuper, r.rolbypassrls, r.rolinherit, r.rolcreaterole], [false, false, false, false], r.rolname);
  for (const table of ['public.patients', 'auth.users', 'storage.objects', 'ops.migrations']) {
    await assert.rejects(t.ctx.db.transaction((tx) => tx.query(`select * from ${table}`)), /permission denied/, table);
  }
  const open = await t.sql(`select c.oid::regclass::text as name from pg_class c where c.relkind = 'r' and not c.relrowsecurity
    and c.relnamespace in ('public'::regnamespace, 'auth'::regnamespace)`);
  assert.deepEqual(open, [], 'every table has row-level security');
});

test('a patient sees only their own file, staff see all, nobody sees any', async () => {
  const files = (token?: string) => t.data(token, { table: 'patients', select: 'id, surname' });
  assert.deepEqual((await files(anna.token)).body.data.map((p: { surname: string }) => p.surname), ['anna']);
  assert.deepEqual((await t.data(anna.token, { table: 'patients', filters: [eq('id', ben.patientId)] })).body.data, []);
  assert.equal((await files(staff.token)).body.data.length, 2);
  assert.equal((await files()).status, 401);
  assert.equal((await files('A'.repeat(43))).status, 401);
  // Staff with only a password see nothing.
  const { body } = await t.ask('auth/sign-in', { email: staff.email, password: PASSWORD });
  assert.deepEqual((await files(body.session.access_token)).body.data, []);
});

test('filters, search, order, limit, count and linked tables work', async () => {
  const ask = async (plan: Record<string, unknown>) => (await t.data(staff.token, { table: 'patients', select: 'surname', ...plan })).body;
  assert.deepEqual((await ask({ order: [{ column: 'surname', ascending: false }] })).data, [{ surname: 'ben' }, { surname: 'anna' }]);
  assert.deepEqual((await ask({ order: [{ column: 'surname', ascending: true }], limit: 1 })).data, [{ surname: 'anna' }]);
  assert.deepEqual((await ask({ filters: [{ op: 'search', columns: ['surname', 'first_names'], value: 'AN%' }] })).data, [{ surname: 'anna' }]);
  assert.deepEqual((await ask({ filters: [{ op: 'in', column: 'surname', value: [] }] })).data, []);
  assert.deepEqual((await ask({ filters: [{ op: 'in', column: 'surname', value: ['ben', 'x'] }] })).data, [{ surname: 'ben' }]);
  assert.equal((await ask({ filters: [{ op: 'not_null', column: 'user_id' }], count: true })).count, 2);

  const words = `It's; -- "fine" $1`;
  const made = await t.ask('rpc/start_thread', { p_patient: anna.patientId, p_subject: 'Hello', p_category: 'admin', p_body: words }, anna.token);
  assert.equal(made.status, 200, JSON.stringify(made.body));
  const threads = await t.data(staff.token, {
    table: 'message_threads', select: 'id, patients(surname), messages(body)', filters: [eq('patients.surname', 'anna')],
  });
  assert.deepEqual(threads.body.data, [{ id: made.body.data, patients: { surname: 'anna' }, messages: [{ body: words }] }]);
  assert.deepEqual((await t.data(staff.token, { table: 'message_threads', filters: [eq('patients.surname', 'ben')] })).body.data, []);
  assert.deepEqual((await t.data(ben.token, { table: 'message_threads', select: 'id, messages(body)' })).body.data, []);
});

test('rows are added and changed as far as the rules allow', async () => {
  const added = await t.data(staff.token, {
    action: 'insert', table: 'patients', values: { first_names: 'New', surname: 'Person', date_of_birth: '1990-02-03', sex: 'male' }, select: 'id, created_at',
  });
  assert.equal(added.status, 200, JSON.stringify(added.body));
  const { id, created_at: created } = added.body.data[0];
  assert.ok(created, 'columns left out get their default');
  const changed = await t.data(staff.token, { action: 'update', table: 'patients', values: { surname: null }, filters: [eq('id', id)], select: 'id' });
  assert.equal(changed.status, 400, 'an empty surname breaks a rule of the table');
  await t.data(staff.token, { action: 'update', table: 'patients', values: { surname: 'Changed' }, filters: [eq('id', id)], select: null });
  assert.equal((await t.sql('select surname from public.patients where id = $1', [id]))[0].surname, 'Changed');
  // A patient cannot make themselves staff, or touch another file.
  await t.data(anna.token, { action: 'update', table: 'profiles', values: { role: 'admin' }, filters: [eq('id', anna.id)], select: null });
  assert.equal((await t.sql('select role from public.profiles where id = $1', [anna.id]))[0].role, 'patient');
  await t.data(anna.token, { action: 'update', table: 'patients', values: { surname: 'Hacked' }, filters: [eq('id', ben.patientId)], select: null });
  assert.equal((await t.sql('select surname from public.patients where id = $1', [ben.patientId]))[0].surname, 'ben');
});

test('a request cannot write SQL, reach other tables, or touch every row', async () => {
  const patients = { table: 'patients', select: 'id' };
  const plans: Record<string, unknown>[] = [
    { table: 'auth.users' }, { table: 'users' }, { table: 'patients; drop table x' }, { table: '__proto__' }, { table: 'constructor' },
    { table: 'payment_events"' }, { table: 'migrations' },
    { ...patients, select: 'id, (select password_hash from auth.users)' }, { ...patients, select: 'id" from public.patients --' },
    { ...patients, select: 'users(email)' }, { ...patients, select: 'id as x' }, { ...patients, select: '' }, { ...patients, select: 7 },
    { ...patients, select: 'messages(body)' },
    { ...patients, filters: [eq('id" or true --', 'x')] }, { ...patients, filters: [eq('toString', 'x')] },
    { ...patients, filters: [{ op: 'or true', column: 'id', value: 'x' }] }, { ...patients, filters: [{ op: 'constructor', column: 'id', value: 'x' }] },
    { ...patients, filters: [null] }, { ...patients, filters: 'x' }, { ...patients, filters: [eq('id', { a: 1 })] },
    { ...patients, filters: [eq('id', null)] }, { ...patients, order: [{ column: 'id; select 1' }] }, { ...patients, order: [null] },
    { ...patients, action: 'truncate' }, { ...patients, action: 'delete' }, { ...patients, action: 'update', values: { surname: 'x' } },
    { ...patients, action: 'insert', values: { 'surname") values (1) --': 1 } }, { ...patients, action: 'insert', values: [] },
    { ...patients, action: 'insert', values: [{ surname: 'a' }, { title: 'b' }] },
  ];
  for (const plan of plans) {
    const { status, body } = await t.data(staff.token, plan);
    assert.deepEqual([status, body.error?.code], [400, 'bad_query'], JSON.stringify(plan));
  }
  const odd = await t.data(staff.token, { ...patients, filters: [eq('id', "' or 1=1 --")] });
  assert.deepEqual([odd.status, odd.body.error.message], [400, 'invalid input'], 'what was typed is not repeated');
  assert.equal((await t.data(staff.token, { ...patients, limit: 1e9 })).status, 200);
});

test('only listed functions, with their own arguments, as the person who asks', async () => {
  const code = async (name: string, args: unknown, token?: string) => (await t.ask(`rpc/${name}`, args, token)).body.error?.code;
  assert.equal(await code('record_website_referral', {}, staff.token), 'not_found');
  assert.equal(await code('pg_sleep', {}, staff.token), 'not_found');
  assert.equal(await code('toString', {}, staff.token), 'not_found');
  assert.equal(await code('log_patient_view', { 'p_patient" => null, x': 1 }, staff.token), 'bad_query');
  assert.equal(await code('log_patient_view', { p_patient: anna.patientId, p_what: 'x' }), 'session_expired');
  assert.ok(await code('unlink_account', { p_patient: ben.patientId }, anna.token), 'a patient cannot unlink anyone');
  // Our own sentences reach the person, Postgres's own do not.
  const unlinked = await t.account('unlinked@example.test');
  const [{ id: type }] = await t.sql('select id from public.appointment_types limit 1');
  const sentence = await t.ask('rpc/request_appointment', { p_type: type, p_starts_at: new Date().toISOString() }, unlinked.token);
  assert.match(sentence.body.error.message, /not linked to a patient file yet/);
  const denied = await t.data(anna.token, { action: 'insert', table: 'audit_log', select: null, values: { action: 'x' } });
  assert.deepEqual([denied.status, denied.body.error.message], [403, 'permission denied']);
  // The check page is for everyone.
  const nobody = await t.ask('rpc/verify_document', { p_serial: 'SN-0123456789' });
  assert.deepEqual([nobody.status, nobody.body], [200, { data: [] }]);
});

test('what staff open is logged under their name', async () => {
  await t.ask('rpc/log_patient_view', { p_patient: anna.patientId, p_what: 'patient file' }, staff.token);
  const rows = await t.sql('select * from public.audit_log order by at desc limit 1');
  assert.deepEqual([rows[0].actor, rows[0].action, rows[0].patient_id], [staff.id, 'view', anna.patientId]);
});

test('failures say nothing about the inside', async (c) => {
  const logged: unknown[] = [];
  c.mock.method(console, 'error', (...a: unknown[]) => logged.push(...a));
  const broken = { ...t.ctx, db: { transaction: async () => { throw Object.assign(new Error('secret detail anna@example.test'), { code: 'XX000' }); } } };
  const answer = await handle(broken as never, new Request('https://x.test/api/data', {
    method: 'POST', headers: { Authorization: `Bearer ${anna.token}` }, body: JSON.stringify({ table: 'patients', action: 'select' }) }));
  assert.equal(answer.status, 500);
  assert.doesNotMatch(await answer.text() + logged.join(' '), /secret|anna/);
  for (const [path, method, status] of [['nothing', 'POST', 404], ['data', 'GET', 405], ['auth/constructor', 'POST', 404], ['data', 'OPTIONS', 204]] as const) {
    assert.equal((await t.raw(path, { method, ...(method === 'POST' ? { body: '{}' } : {}) })).status, status, path);
  }
  assert.equal((await t.raw('data', { method: 'POST', body: '[1' })).status, 400);
  assert.equal((await t.raw('auth/sign-in', { method: 'POST', body: JSON.stringify({ email: 'x'.repeat(20_000) }) })).status, 413);
});
