import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { tidy } from '../../server/src/auth.ts';
import { network } from '../../server/src/http.ts';
import { hashToken, newCode, passwordMatches, seal, totp, totpStep, unseal } from '../../server/src/secrets.ts';
import { PASSWORD, TestServer, codeAt } from './harness.ts';

let t: TestServer;
before(async () => { t = await TestServer.create(); });
after(() => t.close());

const signIn = (email: string, password = PASSWORD, ip?: string) => t.ask('auth/sign-in', { email, password }, undefined, ip);

test('someone signs up with a code from their email, as a patient, and nothing secret is stored readable', async () => {
  const made = await t.ask('auth/sign-up', { email: ' Anna@Example.test ', password: PASSWORD, full_name: 'Anna B' });
  assert.equal(made.status, 200);
  assert.deepEqual(Object.keys(made.body), ['asker']);
  assert.equal((await t.sql('select * from auth.users')).length, 0, 'no account before the code');
  const code = t.codeFor('anna@example.test');
  const done = await t.ask('auth/verify', { asker: made.body.asker, code });
  const { session } = done.body;
  assert.deepEqual([session.user.email, session.aal, session.recovery, session.factor_id], ['anna@example.test', 'aal1', false, null]);

  const all = JSON.stringify([
    await t.sql('select * from auth.users'), await t.sql('select * from auth.sessions'),
    await t.sql('select * from auth.codes'), await t.sql('select * from auth.hits')]);
  assert.ok(!all.includes(PASSWORD) && !all.includes(session.access_token) && !all.includes(code));
  const [profile] = await t.sql('select role, full_name from public.profiles where id = $1', [session.user.id]);
  assert.deepEqual([profile.role, profile.full_name], ['patient', 'Anna B']);
  assert.equal((await t.ask('auth/verify', { asker: made.body.asker, code })).body.error.code, 'otp_expired', 'a code works once');
});

test('an answer never tells whether an address has an account', async () => {
  await t.account('known@example.test');
  await t.forgetLimits();
  const before = t.emails.length;
  for (const path of ['auth/sign-up', 'auth/recover']) {
    const one = await t.ask(path, { email: 'known@example.test', password: PASSWORD });
    await t.forgetLimits();
    const other = await t.ask(path, { email: `new-${path.length}@example.test`, password: PASSWORD });
    await t.forgetLimits();
    assert.equal(one.status, 200);
    assert.deepEqual([one.status, Object.keys(one.body)], [other.status, Object.keys(other.body)]);
  }
  assert.deepEqual(t.emails.slice(before).map((e) => [e.to, /account$/.test(e.subject)]),
    [['known@example.test', true], ['new-12@example.test', false], ['known@example.test', false]], 'only the mailbox learns it');
  const wrong = await signIn('known@example.test', 'not the password');
  const nobody = await signIn('nobody@example.test', 'not the password');
  assert.deepEqual(wrong.body, nobody.body);
  // The limit on emails counts for addresses without an account too.
  for (const email of ['known@example.test', 'nobody@example.test']) {
    await t.forgetLimits();
    await t.ask('auth/recover', { email });
    assert.equal((await t.ask('auth/recover', { email })).body.error.code, 'over_email_send_rate_limit', email);
  }
  // Signing in right after signing up with a password of one's own choosing.
  const after = [];
  for (const email of ['known@example.test', 'nobody-yet@example.test']) {
    await t.forgetLimits();
    await t.ask('auth/sign-up', { email, password: 'a password of a stranger' });
    after.push((await signIn(email, 'a password of a stranger')).body.error.code);
  }
  assert.deepEqual(after, ['email_not_confirmed', 'email_not_confirmed']);
  // A name that Postgres cannot keep.
  for (const email of ['known@example.test', 'nobody-else@example.test']) {
    await t.forgetLimits();
    assert.equal((await t.ask('auth/sign-up', { email, password: PASSWORD, full_name: 'a\0b' })).status, 200);
  }
  await t.forgetLimits();
});

test('someone who signs up again cannot take over the account that is there', async () => {
  const who = await t.account('twice@example.test');
  await t.forgetLimits();
  const { body } = await t.ask('auth/sign-up', { email: who.email, password: 'a password of a stranger' });
  assert.doesNotMatch(t.emails.at(-1)!.text, /\d{8}/);
  await t.forgetLimits();
  await t.ask('auth/resend', { email: who.email, asker: body.asker });
  assert.doesNotMatch(t.emails.at(-1)!.text, /\d{8}/);
  assert.equal((await t.sql(`select * from auth.codes where email = $1 and code_hash is not null`, [who.email])).length, 0);
  assert.equal((await signIn(who.email)).status, 200);
});

test('one connection cannot use up everyone\'s codes, and a used-up allowance is not a dead end', async (c) => {
  c.mock.method(console, 'error', () => undefined);
  const owner = await t.account('owner@example.test');
  await t.forgetLimits();
  // Many IPv6 addresses of one home count as one.
  const answers = [];
  for (let i = 0; i < 13; i++) answers.push((await t.ask('auth/sign-up', { email: `made-up-${i}@example.test`, password: PASSWORD }, undefined, `2001:db8:1:2::${i + 1}`)).status);
  assert.deepEqual([answers[11], answers[12]], [200, 429]);
  // Someone else asking for the owner's code does not keep the owner from asking.
  for (let i = 0; i < 2; i++) await t.ask('auth/recover', { email: owner.email }, undefined, '198.51.100.9');
  assert.equal((await t.ask('auth/recover', { email: owner.email }, undefined, '203.0.113.50')).status, 200);

  const settings = t.ctx.settings as { EMAILS_PER_HOUR: string };
  await t.forgetLimits();
  settings.EMAILS_PER_HOUR = '1';
  await t.ask('auth/sign-up', { email: 'first@example.test', password: PASSWORD });
  const second = await t.ask('auth/sign-up', { email: 'second@example.test', password: PASSWORD });
  assert.equal(t.emails.at(-1)!.to, 'first@example.test');
  await t.ask('auth/recover', { email: owner.email });
  assert.equal(t.emails.at(-1)!.to, owner.email, 'made-up sign-ups do not stop a new password');
  settings.EMAILS_PER_HOUR = '1000';
  await t.forgetLimits();
  await t.ask('auth/resend', { email: 'second@example.test', asker: second.body.asker });
  assert.equal((await t.ask('auth/verify', { asker: second.body.asker, code: t.codeFor('second@example.test') })).status, 200);
});

test('networks: IPv4 as it is, IPv6 by its beginning', () => {
  assert.equal(network('203.0.113.7'), '203.0.113.7');
  const same = ['2001:db8:1:ab02::1', '2001:0DB8:0001:AB77:ffff:1:2:3', '2001:db8:1:ab00:0:0:0:9'].map((ip) => network(ip));
  assert.deepEqual(same, Array(3).fill('2001:db8:1:ab00::/56'));
  assert.notEqual(network('2001:db8:1:ac02::1'), same[0]);
  assert.equal(network('2001:db8:1:ac02::1', 48), '2001:db8:1::/48');
  assert.equal(network('2001:db8::1'), '2001:db8:0:0::/56');
  assert.equal(network('::1'), '0:0:0:0::/56');
});

test('nobody gets their own password confirmed by the owner of an address', async () => {
  // An attacker signs up with someone else's address; the owner signs up too and types the code from their email.
  const attacker = await t.ask('auth/sign-up', { email: 'victim@example.test', password: 'attacker password', full_name: 'X' });
  await t.forgetLimits();
  const owner = await t.ask('auth/sign-up', { email: 'victim@example.test', password: PASSWORD, full_name: 'Owner' });
  const code = t.codeFor('victim@example.test');
  assert.equal((await t.ask('auth/verify', { asker: attacker.body.asker, code })).body.error.code, 'otp_expired');
  assert.equal((await t.ask('auth/verify', { asker: owner.body.asker, code })).status, 200);
  assert.equal((await signIn('victim@example.test', 'attacker password')).body.error.code, 'email_not_confirmed', 'it still waits, without a code');
  assert.equal((await signIn('victim@example.test')).status, 200);
});

test('a code stops working after five wrong tries, and simultaneous tries count', async () => {
  await t.forgetLimits();
  const { body } = await t.ask('auth/sign-up', { email: 'guess@example.test', password: PASSWORD });
  const right = t.codeFor('guess@example.test');
  const wrong = right === '00000000' ? '11111111' : '00000000';
  await Promise.all(Array.from({ length: 5 }, () => t.ask('auth/verify', { asker: body.asker, code: wrong })));
  assert.equal((await t.ask('auth/verify', { asker: body.asker, code: right })).body.error.code, 'otp_expired');
  // A new code on the same request works.
  await t.forgetLimits();
  await t.ask('auth/resend', { email: 'guess@example.test', asker: body.asker });
  assert.equal((await t.ask('auth/verify', { asker: body.asker, code: t.codeFor('guess@example.test') })).status, 200);
});

test('a code runs out after 15 minutes', async () => {
  await t.forgetLimits();
  const { body } = await t.ask('auth/sign-up', { email: 'late@example.test', password: PASSWORD });
  await t.sql(`update auth.codes set code_until = code_until - interval '15 minutes' where email = 'late@example.test'`);
  assert.equal((await t.ask('auth/verify', { asker: body.asker, code: t.codeFor('late@example.test') })).body.error.code, 'otp_expired');
});

test('someone who signed up but never typed the code can finish by signing in', async () => {
  await t.forgetLimits();
  await t.ask('auth/sign-up', { email: 'slow@example.test', password: PASSWORD });
  assert.equal((await signIn('slow@example.test', 'not the password')).body.error.code, 'invalid_credentials');
  const answer = await signIn('slow@example.test');
  assert.equal(answer.body.error.code, 'email_not_confirmed');
  await t.forgetLimits();
  await t.ask('auth/resend', { email: 'slow@example.test', asker: answer.body.error.asker });
  assert.equal((await t.ask('auth/verify', { asker: answer.body.error.asker, code: t.codeFor('slow@example.test') })).status, 200);
});

test('password tries are limited per address and place, and the owner elsewhere still gets in', async () => {
  await t.account('busy@example.test');
  await t.forgetLimits();
  for (let i = 0; i < 10; i++) {
    assert.equal((await signIn('busy@example.test', 'wrong wrong wrong', '198.51.100.1')).body.error.code, 'invalid_credentials');
  }
  assert.equal((await signIn('busy@example.test', PASSWORD, '198.51.100.1')).status, 429);
  assert.equal((await signIn('busy@example.test', PASSWORD, '198.51.100.2')).status, 200);
  await t.forgetLimits();
});

test('weak passwords and odd addresses are refused', async () => {
  for (const password of ['short', 'aaaaaaaaaaaa', '', null, 'x'.repeat(201)]) {
    assert.equal((await t.ask('auth/sign-up', { email: 'weak@example.test', password })).body.error.code, 'weak_password');
  }
  for (const email of ['a b@example.test', 'a@b', 'a@example.test,b@example.test', '<a@example.test>', 'a@example.test\nBcc: x@y.zz', '', 7, 'a\0@example.test']) {
    assert.equal((await t.ask('auth/sign-up', { email, password: PASSWORD })).body.error.code, 'email_address_invalid', String(email));
  }
});

test('an address with an apostrophe is an address', async () => {
  assert.equal((await t.account("o'brien@example.test")).email, "o'brien@example.test");
});

test('a forgotten password: a code, a new password, and every other device is signed out', async () => {
  const who = await t.account('forgot@example.test');
  assert.equal((await t.ask('auth/password', { password: 'another good one' }, who.token)).body.error.code, 'recovery_needed',
    'a stolen phone that is signed in cannot change the password');
  await t.forgetLimits();
  const { body } = await t.ask('auth/recover', { email: who.email });
  const { session } = (await t.ask('auth/verify', { asker: body.asker, code: t.codeFor(who.email) })).body;
  assert.equal(session.recovery, true);
  assert.equal((await t.ask('auth/password', { password: PASSWORD }, session.access_token)).body.error.code, 'same_password');
  assert.equal((await t.ask('auth/password', { password: 'another good one' }, session.access_token)).status, 200);
  assert.match(t.emails.at(-1)!.subject, /password was changed/);
  assert.equal((await t.data(who.token, { table: 'profiles' })).status, 401);
  assert.equal((await t.data(session.access_token, { table: 'profiles' })).status, 200);
  assert.equal((await t.ask('auth/password', { password: 'and a third one' }, session.access_token)).body.error.code, 'recovery_needed');
  assert.equal((await signIn(who.email)).status, 400);
  assert.equal((await signIn(who.email, 'another good one')).status, 200);
});

test('an authenticator app: set up once, every code once, and the older token is worthless', async () => {
  const who = await t.account('staff@example.test', 'staff');
  const elsewhere = (await signIn(who.email)).body.session.access_token;
  const old = who.token;
  const { factorId, secret } = await t.authenticator(who);
  assert.match(t.emails.at(-1)!.subject, /authenticator app/);
  assert.equal((await t.data(old, { table: 'profiles' })).status, 401, 'the token from before the code');
  assert.equal((await t.data(elsewhere, { table: 'profiles' })).status, 401, 'other devices sign in again');
  assert.ok(!JSON.stringify(await t.sql('select * from auth.factors')).includes(secret));

  const again = (await signIn(who.email)).body.session;
  assert.deepEqual([again.aal, again.factor_id], ['aal1', factorId]);
  const step = (code: string) => t.ask('auth/second-step', { factor_id: factorId, code }, again.access_token);
  const [{ last_step: used }] = await t.sql('select last_step from auth.factors where id = $1', [factorId]);
  const usedCode = codeAt(secret, Number(used) - Math.floor(Date.now() / 30_000));
  assert.equal((await step(usedCode)).body.error.code, 'otp_expired', 'the code used for setting up');
  assert.equal((await t.ask('auth/second-step/new', {}, again.access_token)).body.error.code, 'factor_exists', 'a password alone adds no second app');
  const next = await step(codeAt(secret, 1));
  assert.equal(next.body.session.aal, 'aal2');
  assert.deepEqual(next.body.session.amr.map((m: { method: string }) => m.method), ['password', 'totp']);
});

test('an authenticator app cannot be slipped in from a second device, or guessed', async () => {
  const who = await t.account('two@example.test', 'staff');
  const other = (await signIn(who.email)).body.session.access_token;
  const first = (await t.ask('auth/second-step/new', {}, other)).body;
  const { factorId } = await t.authenticator(who);
  assert.notEqual(first.id, factorId);
  const again = (await signIn(who.email)).body.session.access_token;
  assert.equal((await t.ask('auth/second-step', { factor_id: first.id, code: codeAt(first.secret) }, again)).status, 400);
  await t.forgetLimits();
  const tries = [];
  for (let i = 0; i < 11; i++) tries.push((await t.ask('auth/second-step', { factor_id: factorId, code: 'abcdef' }, again)).status);
  assert.equal(tries.at(-1), 429);
  await t.forgetLimits();
});

test('a thief with only the password cannot keep the owner out', async () => {
  // A patient: no authenticator app can be added.
  const patient = await t.account('robbed@example.test');
  assert.equal((await t.ask('auth/second-step/new', {}, patient.token)).body.error.code, 'staff_only');
  // A doctor: the thief's wrong codes do not use up the tries of the doctor's own device.
  const doctor = await t.member('robbed-doctor@example.test', 'doctor');
  const thief = (await signIn(doctor.email)).body.session.access_token;
  for (let i = 0; i < 11; i++) await t.ask('auth/second-step', { factor_id: doctor.factorId, code: 'abcdef' }, thief);
  assert.equal((await t.ask('auth/second-step', { factor_id: doctor.factorId, code: codeAt(doctor.secret, 1) }, thief)).status, 429);
  const mine = await t.ask('auth/second-step', { factor_id: doctor.factorId, code: codeAt(doctor.secret, 1) }, doctor.token);
  assert.equal(mine.status, 200);
  assert.equal(mine.body.session.access_token, doctor.token, 'a lost answer while signing does not sign the doctor out');
});

test('someone who can read the mailbox still needs the authenticator app for a new password', async () => {
  const doctor = await t.member('doctor@example.test', 'doctor');
  await t.forgetLimits();
  const { body } = await t.ask('auth/recover', { email: doctor.email });
  const { session } = (await t.ask('auth/verify', { asker: body.asker, code: t.codeFor(doctor.email) })).body;
  assert.equal((await t.ask('auth/password', { password: 'another good one' }, session.access_token)).body.error.code, 'insufficient_aal');
  const stepped = await t.ask('auth/second-step', { factor_id: doctor.factorId, code: codeAt(doctor.secret, 1) }, session.access_token);
  assert.equal(stepped.body.session.recovery, true);
  assert.equal((await t.ask('auth/password', { password: 'another good one' }, stepped.body.session.access_token)).status, 200);
});

test('sessions end: after signing out, after days unused, and after their longest life', async () => {
  const who = await t.account('ends@example.test');
  const out = (await signIn(who.email)).body.session.access_token;
  assert.equal((await t.ask('auth/sign-out', {}, out)).status, 200);
  assert.equal((await t.data(out, { table: 'profiles' })).status, 401);
  const ages = async (role: string, column: string, age: string) => {
    const token = (await signIn(who.email)).body.session.access_token;
    await t.sql('update public.profiles set role = $2 where id = $1', [who.id, role]);
    await t.sql(`update auth.sessions set ${column} = now() - $2::interval where token_hash = $1`, [hashToken(token), age]);
    const { status } = await t.data(token, { table: 'profiles' });
    await t.sql(`update public.profiles set role = 'patient' where id = $1`, [who.id]);
    await t.forgetLimits();
    return status;
  };
  assert.equal(await ages('patient', 'seen_at', '29 days'), 200);
  assert.equal(await ages('patient', 'seen_at', '31 days'), 401);
  assert.equal(await ages('patient', 'created_at', '91 days'), 401);
  assert.equal(await ages('staff', 'seen_at', '4 days'), 401);
  assert.equal(await ages('staff', 'created_at', '15 days'), 401);
});

test('the nightly clean-up removes only what is old', async () => {
  const who = await t.account('keeps@example.test');
  await t.sql(`insert into auth.hits (key, at) values ('old', now() - interval '2 days')`);
  await tidy(t.ctx);
  assert.equal((await t.sql(`select * from auth.hits where key = 'old'`)).length, 0);
  assert.equal((await t.data(who.token, { table: 'profiles' })).status, 200);
});

test('the small parts: authenticator codes follow the standard, secrets open only for their owner', async () => {
  // RFC 6238, appendix B (SHA-1), cut to six digits.
  const secret = Buffer.from('12345678901234567890');
  assert.deepEqual([59, 1111111109, 20000000000].map((s) => totp(secret, Math.floor(s / 30))), ['287082', '081804', '353130']);
  assert.equal(totpStep(secret, '287082', 59_000), 1);
  assert.equal(totpStep(secret, '287082', 59_000 + 60_000), null);
  const key = t.ctx.settings.AUTH_KEY;
  assert.deepEqual([...unseal(key, 'me', seal(key, 'me', secret))], [...secret]);
  assert.throws(() => unseal(key, 'you', seal(key, 'me', secret)));
  assert.match(newCode(8), /^\d{8}$/);
  assert.equal(await passwordMatches(key, 'x', null), false);
  assert.equal(await passwordMatches(key, 'x', 'nonsense'), false);
});

test('whoever has only the password cannot sign the doctor out elsewhere, or guess codes for weeks', async () => {
  const doctor = await t.member('kept-in@example.test', 'doctor');
  const thief = (await signIn(doctor.email)).body.session.access_token;
  assert.equal((await t.ask('auth/sign-out', { scope: 'others' }, thief)).status, 200);
  assert.equal((await t.data(doctor.token, { table: 'profiles' })).status, 200);
  assert.equal((await t.data(thief, { table: 'profiles' })).status, 401);

  const guesser = (await signIn(doctor.email)).body.session.access_token;
  // Setting up the authenticator app was a try too.
  await t.forgetLimits();
  const guess = () => t.ask('auth/second-step', { factor_id: doctor.factorId, code: 'abcdef' }, guesser);
  for (let i = 0; i < 100; i++) {
    // Ten minutes pass after every ten: only the long count is left.
    if (i % 10 === 0) await t.sql(`update auth.hits set at = at - interval '11 minutes'`);
    assert.equal((await guess()).status, 400);
  }
  await t.sql(`update auth.hits set at = at - interval '11 minutes'`);
  assert.equal((await guess()).status, 429);
  assert.equal((await t.ask('auth/second-step', { factor_id: doctor.factorId, code: codeAt(doctor.secret, 1) }, doctor.token)).status, 200, 'the doctor goes on');
  await t.forgetLimits();
});

test('a stranger can neither finish nor spoil the sign-up of someone else, nor see when it is done', async () => {
  const email = 'spoiled@example.test';
  const strangers = 'a password of a stranger';
  const answer = async (password: string) => (await signIn(email, password)).body.error?.code ?? 'in';
  await t.ask('auth/sign-up', { email, password: PASSWORD });
  await t.forgetLimits();
  await t.ask('auth/sign-up', { email, password: strangers }, undefined, '198.51.100.20');
  assert.equal(await answer(strangers), 'email_not_confirmed');
  const again = await signIn(email);
  assert.equal(again.body.error.code, 'email_not_confirmed', 'a newer sign-up does not make the right password wrong');
  await t.forgetLimits();
  await t.ask('auth/resend', { email, asker: again.body.error.asker });
  assert.equal((await t.ask('auth/verify', { asker: again.body.error.asker, code: t.codeFor(email) })).status, 200);
  assert.equal(await answer(PASSWORD), 'in');
  const { error } = (await signIn(email, strangers)).body;
  assert.equal(error.code, 'email_not_confirmed', 'the same as before the owner joined');
  await t.forgetLimits();
  const sent = t.emails.length;
  await t.ask('auth/resend', { email, asker: error.asker });
  assert.deepEqual([t.emails.length, /\d{8}/.test(t.emails.at(-1)!.text)], [sent + 1, false], 'the owner is told, without a code');
  assert.equal((await t.sql(`select 1 from auth.codes where email = $1 and code_hash is not null`, [email])).length, 0);
});

test('many networks of one connection cannot keep the owner from a code, nor many patients the practice', async (c) => {
  c.mock.method(console, 'error', () => undefined);
  const doctor = await t.member('wanted@example.test', 'doctor');
  await t.forgetLimits();
  for (let i = 1; i <= 20; i++) await t.ask('auth/recover', { email: doctor.email }, undefined, `2001:db8:1:${i.toString(16)}00::1`);
  assert.equal((await t.ask('auth/recover', { email: doctor.email }, undefined, '203.0.113.60')).status, 200);

  const settings = t.ctx.settings as { EMAILS_PER_HOUR: string };
  const patient = await t.account('many@example.test');
  await t.forgetLimits();
  settings.EMAILS_PER_HOUR = '1';
  await t.ask('auth/recover', { email: patient.email }, undefined, '203.0.113.61');
  await t.ask('auth/recover', { email: doctor.email }, undefined, '203.0.113.62');
  assert.equal(t.emails.at(-1)!.to, doctor.email);
  settings.EMAILS_PER_HOUR = '1000';
  await t.forgetLimits();
});

test('a new password whose answer got lost can be sent again', async () => {
  const who = await t.account('lost-answer@example.test');
  await t.forgetLimits();
  const { body } = await t.ask('auth/recover', { email: who.email });
  const token = (await t.ask('auth/verify', { asker: body.asker, code: t.codeFor(who.email) })).body.session.access_token;
  const save = (password: string) => t.ask('auth/password', { password }, token);
  assert.equal((await save('another good password')).status, 200);
  assert.equal((await save('another good password')).status, 200);
  assert.equal((await save('something else again')).body.error.code, 'recovery_needed');
  assert.equal((await signIn(who.email, 'another good password')).status, 200);
});
