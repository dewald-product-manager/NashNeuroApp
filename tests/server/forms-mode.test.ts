// Forms mode: an iPad that patients may hold. Most of these tests try to get out of it, or to see through it.

import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { tidy } from '../../server/src/auth.ts';
import { become } from '../../server/src/db.ts';
import { FUNCTIONS, TABLES } from '../../server/src/schema.gen.ts';
import { codeAt, PASSWORD, TestServer } from './harness.ts';

let t: TestServer;
let anna: Awaited<ReturnType<TestServer['patient']>>;
let staff: Awaited<ReturnType<TestServer['member']>>;
let boss: Awaited<ReturnType<TestServer['member']>>;

before(async () => {
  t = await TestServer.create();
  anna = await t.patient('anna@example.test');
  staff = await t.member('staff@example.test', 'staff');
  boss = await t.member('boss@example.test', 'admin');
});
after(() => t.close());
beforeEach(() => t.forgetLimits());

/** Signs in fully, as a member of staff does on the iPad. */
async function signedIn(who: typeof staff) {
  await t.sql('update auth.factors set last_step = 0');
  const { body } = await t.ask('auth/sign-in', { email: who.email, password: PASSWORD });
  const done = await t.ask('auth/second-step', { factor_id: who.factorId, code: codeAt(who.secret) }, body.session.access_token);
  return done.body.session.access_token as string;
}

async function locked(forms = ['pre-consultation', 'pain-score'], name = 'Reception iPad') {
  const session = await signedIn(staff);
  const { status, body } = await t.ask('forms-mode/lock', { password: PASSWORD, name, forms }, session);
  assert.equal(status, 200, JSON.stringify(body));
  return { session, token: body.forms_mode.token as string };
}

const unlock = async (token: string | undefined, given: Record<string, unknown> = {}) => {
  await t.sql('update auth.factors set last_step = 0');
  return t.ask('forms-mode/unlock', { email: staff.email, password: PASSWORD, code: codeAt(staff.secret), ...given }, token);
};

async function painForm(token: string) {
  const { body } = await t.ask('forms-mode/list', {}, token);
  return body.forms.find((f: { slug: string }) => f.slug === 'pain-score').id as string;
}
const given = { first_names: 'Zola', surname: 'Nkosi', birth_date: '1975-04-30' };
const send = async (token: string, more: Record<string, unknown> = {}) =>
  t.ask('forms-mode/send', { template_id: await painForm(token), attempt: randomUUID(), ...given, answers: { pain_now: 4 }, ...more }, token);

test('locking ends the staff session of that iPad, and only that one', async () => {
  const elsewhere = await signedIn(staff);
  const { session, token } = await locked();
  assert.equal((await t.data(session, { table: 'patients' })).status, 401, 'the old session is dead on the server, not only hidden');
  assert.equal((await t.data(elsewhere, { table: 'patients' })).body.data.length, 1);
  const { body } = await t.ask('forms-mode/list', {}, token);
  assert.equal(body.name, 'Reception iPad');
  assert.deepEqual(body.forms.map((f: { slug: string }) => f.slug), ['pain-score', 'pre-consultation']);
  const [log] = await t.sql(`select actor, action from public.audit_log where table_name = 'forms_devices' order by id desc limit 1`);
  assert.deepEqual(log, { actor: staff.id, action: 'insert' });
});

test('the token for forms opens nothing else on the server', async () => {
  const { token } = await locked();
  for (const table of Object.keys(TABLES)) {
    assert.equal((await t.data(token, { table })).status, 401, table);
  }
  for (const name of Object.keys(FUNCTIONS).filter((n) => n !== 'verify_document')) {
    assert.equal((await t.ask(`rpc/${name}`, {}, token)).status, 401, name);
  }
  for (const name of ['device_forms', 'send_device_form']) assert.equal((await t.ask(`rpc/${name}`, {}, token)).status, 404, name);
  for (const path of ['auth/password', 'auth/second-step/new', 'auth/second-step', 'auth/sign-out', 'payments/checkout', 'forms-mode/lock']) {
    const { status, body } = await t.ask(path, { password: PASSWORD, name: 'x', forms: ['enquiry'], payment_request_id: randomUUID() }, token);
    assert.equal(status, 401, `${path}: ${JSON.stringify(body)}`);
  }
  for (const method of ['GET', 'POST']) {
    const answer = await t.raw(`files/uploads/${anna.id}/x.pdf`, {
      method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/pdf' }, ...(method === 'POST' ? { body: '%PDF-1' } : {}),
    });
    assert.equal(answer.status, 401);
  }
  assert.equal((await t.raw('auth/session', { headers: { Authorization: `Bearer ${token}` } })).status, 401);
});

test('the role behind it has no right to any table, and may call two functions', async () => {
  const tables = await t.sql(`
    select c.oid::regclass::text as name from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public', 'auth', 'storage', 'ops') and c.relkind in ('r', 'v', 'm', 'p')
      and (has_table_privilege('forms_device', c.oid, 'select, insert, update, delete, truncate, references, trigger')
        or has_any_column_privilege('forms_device', c.oid, 'select, insert, update, references'))`);
  assert.deepEqual(tables, []);
  const functions = await t.sql(`
    select p.proname as name from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('forms_device', p.oid, 'execute') order by 1`);
  assert.deepEqual(functions.map((f) => f.name), ['device_forms', 'send_device_form']);
  for (const schema of ['auth', 'private', 'storage', 'ops']) {
    const [r] = await t.sql(`select has_schema_privilege('forms_device', $1, 'usage') as may`, [schema]);
    assert.equal(r.may, false, schema);
  }
  const [role] = await t.sql(`select rolsuper, rolbypassrls, rolinherit, rolcanlogin from pg_roles where rolname = 'forms_device'`);
  assert.deepEqual(role, { rolsuper: false, rolbypassrls: false, rolinherit: false, rolcanlogin: false });
  // And nobody else can use its functions, with or without a made-up iPad.
  await assert.rejects(t.ctx.db.transaction(async (tx) => {
    await become(tx, 'authenticated', { sub: anna.id, role: 'authenticated', forms_device: randomUUID() });
    await tx.query('select * from public.device_forms()');
  }), /permission denied/);
});

test('only staff who finished signing in, with their password, can lock', async () => {
  const ask = (token: string | undefined, more = {}) => t.ask('forms-mode/lock', { password: PASSWORD, name: 'iPad', forms: ['pain-score'], ...more }, token);
  assert.equal((await ask(undefined)).status, 401);
  assert.equal((await ask(anna.token)).body.error.code, 'forms_mode_staff_only');
  const half = (await t.ask('auth/sign-in', { email: staff.email, password: PASSWORD })).body.session.access_token;
  assert.equal((await ask(half)).body.error.code, 'forms_mode_staff_only', 'without the authenticator code');

  const session = await signedIn(staff);
  assert.equal((await ask(session, { password: 'not the password' })).body.error.code, 'wrong_password');
  for (const wrong of [{ name: ' ' }, { forms: [] }, { forms: 'pain-score' }, { forms: ["x'; drop table"] }, { forms: [1] }]) {
    assert.equal((await ask(session, wrong)).status, 400, JSON.stringify(wrong));
  }
  assert.equal((await t.data(session, { table: 'patients' })).status, 200, 'still signed in after all that');
  for (let i = 0; i < 9; i++) await ask(session, { password: 'wrong' });
  assert.equal((await ask(session)).status, 429);
});

test('only staff can unlock, with everything a full sign-in needs', async () => {
  const { token } = await locked();
  const refusedWith = async (more: Record<string, unknown>) => (await unlock(token, more)).body.error?.code;
  assert.equal(await refusedWith({ password: 'wrong' }), 'invalid_credentials');
  assert.equal(await refusedWith({ email: 'nobody@example.test' }), 'invalid_credentials');
  assert.equal(await refusedWith({ code: '' }), 'otp_expired');
  assert.equal(await refusedWith({ code: '000000' }), 'otp_expired');
  // A patient's own account is no way out, and no patient session is made.
  const before = await t.sql('select count(*)::int as n from auth.sessions');
  assert.equal(await refusedWith({ email: anna.email }), 'forms_mode_staff_only');
  assert.deepEqual(await t.sql('select count(*)::int as n from auth.sessions'), before);
  assert.equal((await t.ask('forms-mode/list', {}, token)).status, 200, 'still locked, still working');

  // A colleague can do it, not only who locked it.
  const { status, body } = await unlock(token, { email: boss.email, code: codeAt(boss.secret) });
  assert.equal(status, 200, JSON.stringify(body));
  assert.equal(body.session.aal, 'aal2');
  assert.equal((await t.data(body.session.access_token, { table: 'patients' })).body.data.length, 1);
  assert.equal((await t.ask('forms-mode/list', {}, token)).body.error.code, 'forms_mode_ended', 'the old token is worthless');
  const [log] = await t.sql(`select actor, action, changed_columns from public.audit_log where table_name = 'forms_devices' order by id desc limit 1`);
  assert.deepEqual(log, { actor: boss.id, action: 'update', changed_columns: ['ended_at'] });
});

test('a code from the authenticator app unlocks once', async () => {
  const first = await locked();
  const code = codeAt(staff.secret);
  assert.equal((await unlock(first.token, { code })).status, 200);
  const second = await t.ask('forms-mode/unlock', { email: staff.email, password: PASSWORD, code }, first.token);
  assert.equal(second.body.error.code, 'otp_expired');
});

test('without a second step for staff the password is enough, but a working authenticator app is always asked for', async () => {
  const plain = await t.account('plain@example.test', 'staff');
  const { token } = await locked();
  assert.equal((await unlock(token, { email: plain.email, code: '' })).body.error.code, 'insufficient_aal');
  await t.sql('update public.app_settings set require_staff_mfa = false');
  try {
    assert.equal((await unlock(token, { code: '' })).body.error.code, 'otp_expired');
    const { body } = await unlock(token, { email: plain.email, code: '' });
    assert.equal(body.session.aal, 'aal1');
    assert.equal((await t.ask('forms-mode/lock', { password: PASSWORD, name: 'iPad', forms: ['pain-score'] }, body.session.access_token)).status, 200);
  } finally {
    await t.sql('update public.app_settings set require_staff_mfa = true');
  }
});

test('guessing at the unlock screen stops, without keeping staff from signing in elsewhere', async () => {
  const { token } = await locked();
  for (let i = 0; i < 10; i++) assert.equal((await unlock(token, { password: `wrong ${i}` })).status, 400);
  assert.equal((await unlock(token)).status, 429);
  assert.equal((await t.ask('auth/sign-in', { email: staff.email, password: PASSWORD })).status, 200);
});

test('a form arrives with who filled it in, and nobody can read it but staff', async () => {
  const { token } = await locked();
  const { status, body } = await send(token, { answers: { pain_now: 4, notes: 'Worse at night' } });
  assert.equal(status, 200, JSON.stringify(body));
  assert.match(body.reference, /^NNS-/);
  assert.deepEqual(Object.keys(body), ['reference']);
  const plan = {
    table: 'form_submissions', filters: [{ op: 'eq', column: 'reference', value: body.reference }],
    select: 'submitted_by, patient_id, given_first_names, given_surname, given_birth_date, answers, score, signature_method, forms_devices(name)',
  };
  assert.deepEqual((await t.data(boss.token, plan)).body.data, [{
    submitted_by: null, patient_id: null, given_first_names: 'Zola', given_surname: 'Nkosi', given_birth_date: '1975-04-30',
    answers: { pain_now: 4, notes: 'Worse at night' }, score: 4, signature_method: null, forms_devices: { name: 'Reception iPad' },
  }]);
  assert.deepEqual((await t.data(anna.token, plan)).body.data, []);
  assert.deepEqual((await t.data(anna.token, { table: 'forms_devices' })).body.data, []);
});

test('sent twice because the answer got lost, it is kept once', async () => {
  const { token } = await locked();
  const template = await painForm(token);
  const body = { template_id: template, attempt: randomUUID(), ...given, answers: { pain_now: 7 } };
  const [one, two] = [await t.ask('forms-mode/send', body, token), await t.ask('forms-mode/send', body, token)];
  assert.equal(one.body.reference, two.body.reference);
  // The number of someone else's attempt gives nothing away.
  const other = await locked();
  const stolen = await t.ask('forms-mode/send', body, other.token);
  assert.equal(stolen.status, 400);
  assert.ok(!JSON.stringify(stolen.body).includes(one.body.reference));
});

test('it sends only the forms it was locked to, with real answers to their own questions', async () => {
  const { token } = await locked(['pain-score']);
  const [enquiry] = await t.sql(`select id from public.form_templates where slug = 'enquiry'`);
  const no = async (more: Record<string, unknown>) => {
    const answer = await send(token, more);
    assert.equal(answer.status, 400, JSON.stringify(more));
  };
  await no({ template_id: enquiry.id, answers: { category: 'other', message: 'Hi', consent: true } });
  await no({ template_id: 'x' });
  await no({ attempt: '' });
  await no({ answers: {} });
  await no({ answers: null });
  await no({ answers: [1] });
  await no({ first_names: ' ' });
  await no({ surname: undefined });
  await no({ birth_date: '2999-01-01' });
  await no({ birth_date: '30/04/1975' });
  const { body } = await send(token, { answers: { pain_now: 2, notes: [randomUUID()], made_up: 'x', pain_worst_week: { a: 1 } }, patient_id: anna.patientId, device_id: randomUUID() });
  const [kept] = await t.sql('select answers, patient_id from public.form_submissions where reference = $1', [body.reference]);
  assert.deepEqual(kept, { answers: { pain_now: 2 }, patient_id: null });
});

const intake = {
  email: 'z@example.test', surname: 'Nkosi', firstNames: 'Zola', mobile: '0720000000', accSameAsPatient: true, acceptTerms: true, sendConsent: true,
};

test('the signed form says how it was signed, asks for no fingerprint and offers no files', async () => {
  const { token } = await locked();
  const form = (await t.ask('forms-mode/list', {}, token)).body.forms.find((f: { slug: string }) => f.slug === 'pre-consultation');
  assert.equal(form.version, 2);
  const words = JSON.stringify(form.schema);
  assert.ok(!/fingerprint|"upload"/.test(words));
  assert.match(words, /typing my name here and sending this form is my electronic signature/);
  assert.ok(form.schema.sections.every((s: { fields: unknown[] }) => s.fields.length));

  assert.equal((await send(token, { template_id: form.id, answers: intake })).status, 400, 'not signed');
  const { body } = await send(token, { template_id: form.id, answers: intake, signed_name: 'Zola Nkosi', signature_method: 'typed_name_device_auth' });
  const [kept] = await t.sql('select signed_name, signature_method, signed_at is not null as at from public.form_submissions where reference = $1', [body.reference]);
  assert.deepEqual(kept, { signed_name: 'Zola Nkosi', signature_method: 'typed_name_at_practice', at: true });
});

test('nobody signed in can pretend that a form came from an iPad in forms mode', async () => {
  const { token } = await locked();
  const [device] = await t.sql('select id from public.forms_devices order by created_at desc limit 1');
  const made = await t.data(anna.token, {
    table: 'form_submissions', action: 'insert', select: 'device_id, given_surname, submitted_by, patient_id',
    values: {
      template_id: await painForm(token), answers: { pain_now: 1 }, device_id: device.id, device_attempt: randomUUID(),
      given_first_names: 'X', given_surname: 'Y', given_birth_date: '1980-01-01',
    },
  });
  assert.deepEqual(made.body.data, [{ device_id: null, given_surname: null, submitted_by: anna.id, patient_id: anna.patientId }]);
});

test('staff put the form in a file, which finishes the request for it, and can take it out again', async () => {
  const { token } = await locked();
  const eq = (column: string, value: unknown) => ({ op: 'eq', column, value });
  const asked = await t.data(boss.token, {
    table: 'form_assignments', action: 'insert', select: 'id', values: { patient_id: anna.patientId, template_slug: 'pain-score' } });
  const assignment = asked.body.data[0].id;
  const open = async () => (await t.sql('select status, submission_id is not null as has from public.form_assignments where id = $1', [assignment]))[0];
  const { body } = await send(token);
  const move = (patient_id: string | null, who = boss.token) => t.data(who, {
    table: 'form_submissions', action: 'update', select: 'id', filters: [eq('reference', body.reference)], values: { patient_id } });

  assert.deepEqual((await move(anna.patientId, anna.token)).body.data, [], 'a patient cannot take it');
  assert.deepEqual(await open(), { status: 'open', has: false });
  assert.equal((await move(anna.patientId)).body.data.length, 1);
  assert.deepEqual(await open(), { status: 'done', has: true });
  const mine = () => t.data(anna.token, { table: 'form_submissions', filters: [eq('reference', body.reference)], select: 'id' });
  assert.equal((await mine()).body.data.length, 1);
  await move(null);
  assert.deepEqual(await open(), { status: 'open', has: false });
  assert.equal((await mine()).body.data.length, 0);
  const changed = await t.data(boss.token, {
    table: 'form_submissions', action: 'update', select: 'id', filters: [eq('reference', body.reference)], values: { given_surname: 'Other' } });
  assert.equal(changed.status, 403);
});

test('staff stop an iPad from another device, for good, and it can still be unlocked', async () => {
  const { token } = await locked();
  const eq = (column: string, value: unknown) => ({ op: 'eq', column, value });
  const { body } = await t.data(boss.token, { table: 'forms_devices', filters: [{ op: 'is_null', column: 'ended_at' }], order: [{ column: 'created_at', ascending: false }] });
  const { id, locked_by: by } = body.data[0];
  assert.equal(by, staff.id);
  assert.ok(!JSON.stringify(body).includes('token'));
  const set = (values: Record<string, unknown>, who = boss.token) =>
    t.data(who, { table: 'forms_devices', action: 'update', select: 'id, ended_at', filters: [eq('id', id)], values });
  assert.deepEqual((await set({ ended_at: '2026-01-01' }, anna.token)).body.data, []);
  assert.equal((await set({ name: 'x' })).status, 403);
  const ended = (await set({ ended_at: '2020-01-01T00:00:00Z' })).body.data[0].ended_at;
  assert.ok(new Date(ended).getFullYear() > 2020, 'the time of the server');
  assert.equal((await set({ ended_at: null })).body.data[0].ended_at, ended);
  assert.equal((await t.ask('forms-mode/send', {}, token)).body.error.code, 'forms_mode_ended');
  assert.equal((await unlock(token)).status, 200);
});

test('an iPad that was away for a month, and one that sends too much, are refused', async () => {
  const { token } = await locked();
  const template = await painForm(token);
  const once = () => t.ask('forms-mode/send', { template_id: template, attempt: randomUUID(), ...given, answers: { pain_now: 1 } }, token);
  for (let i = 0; i < 60; i++) assert.equal((await once()).status, 200);
  assert.equal((await once()).status, 429);
  await t.sql(`update public.forms_devices set seen_at = now() - interval '31 days' where ended_at is null`);
  assert.equal((await t.ask('forms-mode/list', {}, token)).body.error.code, 'forms_mode_ended');
  await tidy(t.ctx);
  assert.deepEqual(await t.sql('select * from auth.forms_tokens'), []);
  assert.deepEqual(await t.sql('select id from public.forms_devices where ended_at is null'), []);
});

test('a phone on the same Wi-Fi cannot use up the tries of an iPad', async () => {
  const { token } = await locked();
  for (let i = 0; i < 45; i++) await unlock(undefined, { password: `wrong ${i}` });
  assert.equal((await unlock(undefined)).status, 429, 'without an iPad, the address is counted');
  assert.equal((await unlock('x'.repeat(43))).status, 429, 'a made-up token is no iPad');
  // Nor one iPad those of another, and a stopped iPad still counts as itself.
  const other = await locked();
  for (let i = 0; i < 11; i++) await unlock(other.token, { password: `wrong ${i}` });
  assert.equal((await unlock(other.token)).status, 429);
  await t.sql('update public.forms_devices set ended_at = now() where ended_at is null');
  assert.equal((await unlock(token)).status, 200);
});

const formId = async (reference: string) => (await t.sql('select id from public.form_submissions where reference = $1', [reference]))[0].id as string;
const makeFile = (form: string, details: Record<string, unknown>, who = boss.token) =>
  t.ask('rpc/make_file_for_form', { p_form: form, p_details: details }, who);

test('a new patient file is made together with putting the form in it, once', async () => {
  const { token } = await locked();
  const form = await formId((await send(token)).body.reference);
  const details = { first_names: 'Zola', surname: 'Made', date_of_birth: '1975-04-30', id_number: '7504300000081', user_id: anna.id, goodx_reference: 'X' };
  const files = () => t.sql(`select id, user_id, goodx_reference, created_by from public.patients where surname = 'Made'`);

  assert.ok((await makeFile(form, details, anna.token)).status >= 400, 'a patient cannot');
  assert.equal((await makeFile(form, { ...details, surname: '' })).status, 400);
  assert.deepEqual(await files(), []);

  const answers = await Promise.all([makeFile(form, details), makeFile(form, details, staff.token)]);
  assert.deepEqual(answers.map((a) => a.status).sort(), [200, 400], JSON.stringify(answers.map((a) => a.body)));
  const made = await files();
  assert.equal(made.length, 1);
  assert.equal(made[0].user_id, null, 'no account and no GoodX number can be slipped in');
  assert.equal(made[0].goodx_reference, null);
  assert.ok([boss.id, staff.id].includes(made[0].created_by));
  assert.deepEqual(await t.sql('select patient_id from public.form_submissions where id = $1', [form]), [{ patient_id: made[0].id }]);
  assert.match((await makeFile(form, details)).body.error.message, /in a patient file already/);

  // Another form with the same ID number belongs in the same file.
  const next = await formId((await send(token)).body.reference);
  assert.match((await makeFile(next, details)).body.error.message, /file with this ID number already/);
  assert.equal((await files()).length, 1);
});

test('only a form from an iPad in forms mode can become a new file', async () => {
  const { token } = await locked();
  const own = await t.data(anna.token, { table: 'form_submissions', action: 'insert', select: 'id', values: { template_id: await painForm(token), answers: { pain_now: 1 } } });
  const { body } = await makeFile(own.body.data[0].id, { surname: 'Nobody' });
  assert.match(body.error.message, /did not come from an iPad/);
  assert.deepEqual(await t.sql(`select id from public.patients where surname = 'Nobody'`), []);
});

test('a form finishes only a request that was there when it was filled in, and a request opened again reminds again', async () => {
  const ben = await t.patient('ben-forms@example.test');
  const { token } = await locked();
  const ask = async () => (await t.data(boss.token, {
    table: 'form_assignments', action: 'insert', select: 'id', values: { patient_id: ben.patientId, template_slug: 'pain-score' } })).body.data[0].id as string;
  const statusOf = async (id: string) => (await t.sql('select status from public.form_assignments where id = $1', [id]))[0].status;
  const reminders = async (id: string) => (await t.sql('select count(*)::int as n from public.reminders where related_id = $1 and dismissed_at is null', [id]))[0].n;
  const move = (form: string, patient_id: string | null) => t.data(boss.token, {
    table: 'form_submissions', action: 'update', select: 'id', filters: [{ op: 'eq', column: 'id', value: form }], values: { patient_id } });

  const old = await formId((await send(token)).body.reference);
  const request = await ask();
  await move(old, ben.patientId);
  assert.equal(await statusOf(request), 'open', 'asked after the form was filled in');
  assert.equal(await reminders(request), 1);

  const fresh = await formId((await send(token)).body.reference);
  await move(fresh, ben.patientId);
  assert.equal(await statusOf(request), 'done');
  assert.equal(await reminders(request), 0);
  await move(fresh, null);
  assert.equal(await statusOf(request), 'open');
  assert.equal(await reminders(request), 1);

  // Sent by the patient while the wrong form was in their file: taking that out asks them nothing again.
  await move(fresh, ben.patientId);
  const own = (await t.data(ben.token, { table: 'form_submissions', action: 'insert', select: 'id', values: { template_id: await painForm(token), answers: { pain_now: 1 } } })).body.data[0].id;
  await move(fresh, null);
  assert.deepEqual(await t.sql('select status, submission_id from public.form_assignments where id = $1', [request]), [{ status: 'done', submission_id: own }]);
  assert.equal(await reminders(request), 0);

  // Ben's own log shows the form going in and coming out, each time.
  const log = (await t.data(ben.token, { table: 'audit_log', select: 'changed_columns', filters: [{ op: 'eq', column: 'row_id', value: fresh }] })).body.data;
  assert.equal(log.length, 4, JSON.stringify(log));
});

test('a form taken out of a file is new again', async () => {
  const { token } = await locked();
  const form = await formId((await send(token)).body.reference);
  const change = async (values: Record<string, unknown>) => {
    const { status, body } = await t.data(boss.token, { table: 'form_submissions', action: 'update', select: 'status, patient_id, reviewed_by', filters: [{ op: 'eq', column: 'id', value: form }], values });
    assert.equal(status, 200, JSON.stringify(body));
    return body.data[0];
  };
  await change({ patient_id: anna.patientId });
  await change({ status: 'reviewed', reviewed_by: boss.id, reviewed_at: new Date().toISOString() });
  assert.deepEqual(await change({ patient_id: null, status: 'submitted', reviewed_by: null, reviewed_at: null, filed_at: null }),
    { status: 'submitted', patient_id: null, reviewed_by: null });
});
