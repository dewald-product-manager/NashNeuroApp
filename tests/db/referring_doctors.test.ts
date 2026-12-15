import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { TestDb, refused, type Person } from './harness.ts';

let t: TestDb;
let patient: Person;
let reception: Person;

before(async () => {
  t = await TestDb.create();
  patient = await t.person('alice@example.com');
  reception = await t.person('reception@example.com', 'staff');
});
after(() => t.close());

const arrives = (reference: string, email = 'Dr.Test@Example.com', name = 'Dr Test', phone = '', urgency = 'Soon') =>
  t.asService((tx) => tx.query<{ added: boolean }>(
    `select public.record_website_referral($1, now(), 'B Patient', $2, $3, $4, $5, '0123456', '') as added`,
    [reference, urgency, name, email, phone]));

test('a website referral adds the doctor once and waits for feedback', async () => {
  assert.equal((await arrives('NNS-AAA111')).rows[0]!.added, true);
  assert.equal((await arrives('NNS-AAA111')).rows[0]!.added, false, 'the same referral again changes nothing');
  assert.equal((await arrives('NNS-BBB222', 'dr.test@example.com', 'Someone Else', '011 555 0100', 'nonsense')).rows[0]!.added, true);
  const { rows: doctors } = await t.sql('select full_name, email, phone, source from public.referring_doctors');
  assert.deepEqual(doctors, [{ full_name: 'Dr Test', email: 'dr.test@example.com', phone: '011 555 0100', source: 'website' }],
    'found by email; the website fills blanks and never renames');
  const { rows } = await t.sql('select reference, urgency, feedback_status from public.doctor_referrals order by reference');
  assert.deepEqual(rows, [
    { reference: 'NNS-AAA111', urgency: 'Soon', feedback_status: 'waiting' },
    { reference: 'NNS-BBB222', urgency: null, feedback_status: 'waiting' },
  ]);
});

test('only staff with MFA see the list, and nobody signed in can call the website\'s function', async () => {
  const seen = (who: Person, aal: 'aal1' | 'aal2') => t.as(who, async (tx) =>
    (await tx.query('select id from public.doctor_referrals')).rows.length, { aal });
  assert.equal(await seen(patient, 'aal2'), 0);
  assert.equal(await seen(reception, 'aal1'), 0);
  assert.equal(await seen(reception, 'aal2'), 2);
  for (const who of [patient, reception, 'anon'] as const) {
    assert.match(await refused(t.as(who, (tx) => tx.query(
      `select public.record_website_referral('NNS-CCC333', now(), 'X', 'Soon', 'X', 'x@example.com', '', '', '')`), { aal: 'aal2' })),
      /permission denied/);
  }
});

test('marking feedback records who and when, and cannot be faked', async () => {
  await t.asMfa(reception, (tx) => tx.query(`update public.doctor_referrals set feedback_status = 'sent' where reference = 'NNS-AAA111'`));
  const { rows } = await t.sql<{ feedback_by: string; feedback_at: Date }>(
    `select feedback_by, feedback_at from public.doctor_referrals where reference = 'NNS-AAA111'`);
  assert.equal(rows[0]!.feedback_by, reception.id);
  assert.ok(rows[0]!.feedback_at);
  assert.match(await refused(t.asMfa(reception, (tx) => tx.query(
    `update public.doctor_referrals set feedback_by = null where reference = 'NNS-AAA111'`))), /permission denied/);
  assert.match(await refused(t.asMfa(reception, (tx) => tx.query('delete from public.doctor_referrals'))), /permission denied/);
});

test('staff can add and correct a doctor by hand', async () => {
  await t.asMfa(reception, (tx) => tx.query(
    `insert into public.referring_doctors (full_name, email) values ('Dr Hand', 'hand@example.com')`));
  await t.asMfa(reception, (tx) => tx.query(`update public.referring_doctors set phone = '010 555 0000' where email = 'hand@example.com'`));
  assert.equal((await t.sql(`select 1 from public.referring_doctors where phone = '010 555 0000' and source = 'practice'`)).rows.length, 1);
});
