// The app's only way to the server, against the real server code: what happens to the session when answers are
// late, lost or refused. React Native and the keystore are stand-ins.

import './resolve.ts';
import { after, before, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { TestServer, codeAt } from '../server/harness.ts';

process.env.EXPO_PUBLIC_API_URL = 'https://app.example.test';

/** The device's storage, slow, as a keystore is. */
const stored = new Map<string, string>();
const step = () => new Promise((r) => setTimeout(r, 2));
mock.module('../../src/lib/secureStorage.ts', {
  namedExports: {
    secureStorage: {
      getItem: async (k: string) => stored.get(k) ?? null,
      setItem: async (k: string, v: string) => { await step(); await step(); stored.set(k, v); },
      removeItem: async (k: string) => { await step(); stored.delete(k); },
    },
  },
});

let t: TestServer;
let backend: typeof import('../../src/lib/backend.ts')['backend'];
/** Comes between the app and the server: hold an answer, or lose it. */
let between: (path: string, answer: Response) => Promise<Response> = async (_, answer) => answer;

before(async () => {
  t = await TestServer.create();
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname.replace('/api/', '');
    const { signal: _, ...rest } = init;
    return between(path, await t.raw(path, rest));
  }) as typeof fetch;
  ({ backend } = await import('../../src/lib/backend.ts'));
});
after(() => t.close());
beforeEach(async () => {
  between = async (_, answer) => answer;
  await t.forgetLimits();
  await backend.auth.signOut();
});

const PASSWORD = 'correct horse battery';
const soon = <T>(work: Promise<T>) => Promise.race([work, new Promise<never>((_, no) => setTimeout(() => no(new Error('it never answered')), 4000))]);
const doctorSignedIn = async (email: string) => {
  const doctor = await t.member(email, 'doctor');
  await t.sql('update auth.factors set last_step = 0');
  assert.equal((await backend.auth.signIn(email, PASSWORD)).error, null);
  return doctor;
};

test('signing up, reading, and signing out leaves nothing on the device', async () => {
  assert.equal((await backend.auth.signUp('app@example.test', PASSWORD, 'App Person')).error, null);
  assert.equal((await backend.auth.typeCode('00000000')).error?.code, 'otp_expired');
  assert.equal((await backend.auth.typeCode(t.codeFor('app@example.test'))).error, null);
  const me = await backend.from('profiles').select('full_name, role').single();
  assert.deepEqual(me.data, { full_name: 'App Person', role: 'patient' });
  assert.equal((await backend.from('patients').select('id').single()).error?.code, 'not_one_row');
  assert.deepEqual((await backend.from('patients').select('id').maybeSingle()).data, null);
  assert.equal((await backend.from('patients').count()).count, 0);
  assert.equal(stored.size, 1);
  await backend.auth.signOut();
  assert.equal(stored.size, 0);
  assert.equal((await backend.from('profiles').select('id')).error?.code, 'session_expired');
});

test('signing out while the session is still being saved leaves nothing on the device', async () => {
  await t.account('quick@example.test');
  const signingIn = backend.auth.signIn('quick@example.test', PASSWORD);
  while (!(await backend.auth.getSession())) await new Promise((r) => setImmediate(r));
  await Promise.all([signingIn, backend.auth.signOut()]);
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(stored.size, 0);
});

test('a code typed on a session that has ended leads to sign-in, not to waiting for ever', async () => {
  const doctor = await doctorSignedIn('ended@example.test');
  await t.sql('delete from auth.sessions');
  const { error } = await soon(backend.auth.secondStep(doctor.factorId, codeAt(doctor.secret)));
  assert.equal(error?.code, 'session_expired');
  assert.equal(await backend.auth.getSession(), null);
});

test('a request that crosses the new token is sent again and nobody is thrown out', async () => {
  const doctor = await doctorSignedIn('crossing@example.test');
  let release = () => {};
  const held = new Promise<void>((r) => { release = r; });
  between = async (path, answer) => {
    if (path === 'auth/second-step') await held;
    return answer;
  };
  const step2 = backend.auth.secondStep(doctor.factorId, codeAt(doctor.secret));
  await new Promise((r) => setTimeout(r, 300));
  const query = backend.from('profiles').select('id').eq('id', doctor.id).single();
  const asked = Promise.resolve(query);
  await new Promise((r) => setTimeout(r, 100));
  release();
  assert.equal((await soon(step2)).error, null);
  assert.deepEqual((await soon(asked)).data, { id: doctor.id });
  assert.equal((await backend.auth.getSession())?.aal, 'aal2');
});

test('signing out while a code is being checked stays signed out', async () => {
  const doctor = await doctorSignedIn('leaving@example.test');
  let release = () => {};
  const held = new Promise<void>((r) => { release = r; });
  between = async (path, answer) => {
    if (path === 'auth/second-step') await held;
    return answer;
  };
  const step2 = backend.auth.secondStep(doctor.factorId, codeAt(doctor.secret));
  await new Promise((r) => setTimeout(r, 300));
  await backend.auth.signOut();
  release();
  assert.equal((await soon(step2)).error?.code, 'session_expired');
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(await backend.auth.getSession(), null);
  assert.equal(stored.size, 0);
  assert.equal((await t.sql('select * from auth.sessions where user_id = $1 and second_step_at is not null and token_hash <> $2', [doctor.id, 'x'])).length, 1,
    'only the one the test itself made is left');
});

test('what one person sent is never sent again as the next', async () => {
  const anna = await t.account('first-person@example.test');
  const ben = await t.account('next-person@example.test');
  await t.forgetLimits();
  await backend.auth.signIn(anna.email, PASSWORD);
  let hold = true;
  let release = () => {};
  const held = new Promise<void>((r) => { release = r; });
  const real = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    if (hold && String(url).endsWith('/data')) { hold = false; await held; }
    return real(url, init);
  }) as typeof fetch;
  const late = Promise.resolve(backend.from('consents').insert({ kind: 'practice_news', version: '1', granted: true }));
  await new Promise((r) => setTimeout(r, 50));
  await backend.auth.signOut();
  await new Promise((r) => setTimeout(r, 50));
  await backend.auth.signIn(ben.email, PASSWORD);
  release();
  assert.equal((await soon(late)).error?.code, 'session_expired');
  globalThis.fetch = real;
  assert.equal((await t.sql('select * from public.consents')).length, 0);
  assert.equal((await backend.auth.getSession())?.user.id, ben.id, 'and the next person stays signed in');
});

test('when the answer is lost, what was saved is not reported as not sent', async () => {
  const who = await t.account('lost@example.test');
  await t.forgetLimits();
  await backend.auth.signIn(who.email, PASSWORD);
  const before = (await t.sql('select 1 from public.consents')).length;
  between = async (_, answer) => {
    await answer.text();
    throw new TypeError('Network request failed');
  };
  const saved = await backend.from('consents').insert({ kind: 'practice_news', version: '1', granted: true });
  const read = await backend.from('profiles').select('id');
  const again = await backend.rpc('available_slots', {});
  assert.deepEqual([saved.error?.code, read.error?.code, again.error?.code], ['no_answer', 'no_connection', 'no_connection']);
  assert.equal((await backend.rpc('start_thread', {})).error?.code, 'no_answer');
  assert.equal((await t.sql('select 1 from public.consents')).length, before + 1, 'it was saved');
});

// -------------------------------------------------------------- forms mode

const staffSignedIn = async (email: string) => {
  const who = await t.member(email, 'staff');
  await t.sql('update auth.factors set last_step = 0');
  assert.equal((await backend.auth.signIn(email, PASSWORD)).error, null);
  assert.equal((await backend.auth.secondStep(who.factorId, codeAt(who.secret))).error, null);
  await t.sql('update auth.factors set last_step = 0');
  return who;
};
/** As if the app was closed and opened again: only what is stored is left. */
let starts = 0;
const restarted = async () =>
  ((await import(`../../src/lib/backend.ts?start=${++starts}`)) as typeof import('../../src/lib/backend.ts')).backend;

test('locked to forms: nobody is signed in, also after a restart, and only staff bring the app back', async () => {
  const who = await staffSignedIn('kiosk@example.test');
  const told: [boolean, string | undefined][] = [];
  const stop = backend.auth.onChange((session, device) => told.push([session !== null, device?.name]));
  assert.equal((await backend.formsMode.lock('not the password', 'Front desk', ['pain-score'])).error?.code, 'wrong_password');
  assert.ok(await backend.auth.getSession(), 'still signed in');
  assert.equal(told.length, 0);

  assert.equal((await backend.formsMode.lock(PASSWORD, 'Front desk', ['pain-score'])).error, null);
  stop();
  assert.deepEqual(told, [[false, 'Front desk']], 'one change: no moment with both, or with neither');
  const kept = [...stored.values()].join();
  assert.ok(!kept.includes('access_token') && !kept.includes(who.email), 'no trace of the staff session on the device');

  for (const app of [backend, await restarted()]) {
    assert.equal(await app.auth.getSession(), null);
    assert.equal((await app.formsMode.device())?.name, 'Front desk');
    assert.equal((await app.from('patients').select('id')).error?.code, 'session_expired');
    await app.auth.signOut();
    assert.equal((await app.formsMode.device())?.name, 'Front desk', 'neither a refusal nor signing out opens it');
    assert.equal((await app.formsMode.forms()).data?.length, 1);
  }
  assert.equal((await backend.formsMode.unlock(who.email, PASSWORD, '000000')).error?.code, 'otp_expired');
  assert.ok(await backend.formsMode.device());
  assert.equal((await backend.formsMode.unlock(who.email, PASSWORD, codeAt(who.secret))).error, null);
  assert.equal(await backend.formsMode.device(), null);
  assert.equal((await backend.auth.getSession())?.aal, 'aal2');
  assert.equal((await (await restarted()).formsMode.device()), null);
});

test('an answer that comes back while the iPad is being locked changes nothing', async () => {
  const who = await staffSignedIn('late@example.test');
  const seen: boolean[] = [];
  const stop = backend.auth.onChange((session, device) => seen.push(Boolean(session || device)));
  // The server has locked the iPad, but its answer is still on its way when another request is refused.
  between = async (path, answer) => {
    if (path === 'forms-mode/lock') await new Promise((r) => setTimeout(r, 150));
    return answer;
  };
  const lock = backend.formsMode.lock(PASSWORD, 'Front desk', ['pain-score']);
  while ((await t.sql('select 1 from public.forms_devices d join public.profiles p on p.id = d.locked_by where p.id = $1', [who.id])).length === 0) await step();
  const late = await soon(Promise.resolve(backend.from('patients').select('id')));
  assert.equal(late.error?.code, 'session_expired');
  assert.equal((await lock).error, null);
  stop();
  assert.deepEqual(seen, [true], 'the sign-in page never flashes by');
  assert.equal((await backend.formsMode.unlock(who.email, PASSWORD, codeAt(who.secret))).error, null);
});

test('the answer to locking got lost: nobody is signed in any more', async () => {
  await staffSignedIn('lost-lock@example.test');
  between = async (path, answer) => {
    if (path === 'forms-mode/lock') throw new Error('connection lost');
    return answer;
  };
  assert.equal((await backend.formsMode.lock(PASSWORD, 'Front desk', ['pain-score'])).error?.code, 'no_connection');
  assert.equal(await backend.auth.getSession(), null);
});
