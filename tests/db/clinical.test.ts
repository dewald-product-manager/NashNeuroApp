import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { TestDb, refused, type Person } from './harness.ts';

let t: TestDb;
let alice: Person & { patientId: string };
let bob: Person & { patientId: string };
let reception: Person;
let admin: Person;
let doctor: Person;
let otherDoctor: Person;
let practitionerId: string;
let otherPractitionerId: string;

before(async () => {
  t = await TestDb.create();
  alice = await t.linkedPatient('alice@example.com', { first_names: 'Alice', surname: 'Ash' });
  bob = await t.linkedPatient('bob@example.com', { address: null });
  reception = await t.person('reception@example.com', 'staff');
  admin = await t.person('admin@example.com', 'admin');
  doctor = await t.person('doctor@example.com', 'doctor');
  otherDoctor = await t.person('locum@example.com', 'doctor');
  const add = async (profile: string, name: string) => (await t.sql<{ id: string }>(
    `insert into public.practitioners (profile_id, full_name, initials, surname, qualifications, hpcsa_number)
     values ($1, $2, 'T', 'Doctor', 'MBChB, FCS (SA) Neurosurgery', 'MP0000000') returning id`,
    [profile, name])).rows[0]!.id;
  practitionerId = await add(doctor.id, 'Dr Test Doctor');
  otherPractitionerId = await add(otherDoctor.id, 'Dr Locum');
});
after(() => t.close());

const draftSickNote = (patientId: string, extra = '') => t.asMfa(reception, (tx) => tx.query<{ id: string; serial: string }>(
  `insert into public.sick_notes (patient_id, practitioner_id, examined_at, basis, fitness, from_date, to_date${extra ? ', diagnosis_disclosed, diagnosis_lay' : ''})
   values ($1, $2, now() - interval '1 hour', 'examination', 'unfit', current_date, current_date + 6${extra ? `, true, '${extra}'` : ''})
   returning id, serial`, [patientId, practitionerId]));

test('reception drafts a sick note; the patient cannot see the draft', async () => {
  const { rows } = await draftSickNote(alice.patientId);
  assert.match(rows[0]!.serial, /^SN-[0-9A-F]{10}$/);
  const seen = await t.as(alice, (tx) => tx.query('select id from public.sick_notes'));
  assert.equal(seen.rows.length, 0);
});

test('a diagnosis can only go on a sick note with the patient\'s consent', async () => {
  const msg = await refused(t.asMfa(reception, (tx) => tx.query(
    `insert into public.sick_notes (patient_id, practitioner_id, examined_at, basis, fitness, from_date, to_date, diagnosis_lay)
     values ($1, $2, now(), 'examination', 'unfit', current_date, current_date, 'Back pain')`,
    [alice.patientId, practitionerId])));
  assert.match(msg, /sick_note_diagnosis_needs_consent/);
});

test('only the doctor named on the note can sign it, and only with MFA', async () => {
  const { rows } = await draftSickNote(alice.patientId);
  const id = rows[0]!.id;
  assert.match(await refused(t.asMfa(reception, (tx) => tx.query('select public.sign_sick_note($1)', [id]))),
    /Only the doctor/);
  assert.match(await refused(t.as(doctor, (tx) => tx.query('select public.sign_sick_note($1)', [id]))),
    /Only the doctor/);
  assert.match(await refused(t.asMfa(otherDoctor, (tx) => tx.query('select public.sign_sick_note($1)', [id]))),
    /only sign as yourself/);
  const forged = await refused(t.asMfa(reception, (tx) => tx.query(
    `update public.sick_notes set status = 'signed' where id = $1`, [id])));
  assert.match(forged, /row-level security/, 'staff cannot mark a note signed themselves');
});

test('until the practice decides otherwise, a sick note is printed for a handwritten signature', async () => {
  const { rows } = await draftSickNote(alice.patientId);
  const { rows: signed } = await t.asMfa(doctor, (tx) => tx.query<{ status: string; signature_level: string }>(
    'select status, signature_level from public.sign_sick_note($1)', [rows[0]!.id]));
  assert.deepEqual(signed[0], { status: 'print_to_sign', signature_level: 'handwritten' });
  const reminder = await t.as(alice, (tx) => tx.query<{ body: string }>(
    'select body from public.reminders where related_id = $1', [rows[0]!.id]));
  assert.match(reminder.rows[0]!.body, /Collect the signed original/);
});

test('only an admin switches on electronic signing of sick notes; nobody can claim an AES from the app', async () => {
  const byDoctor = await t.asMfa(doctor, (tx) => tx.query(`update public.app_settings set sick_note_signing = 'electronic'`));
  assert.equal(byDoctor.affectedRows ?? 0, 0);
  const aes = await refused(t.asMfa(admin, (tx) => tx.query(`update public.app_settings set aes_provider = 'fake'`)));
  assert.match(aes, /permission denied/);
  const ok = await t.asMfa(admin, (tx) => tx.query(`update public.app_settings set sick_note_signing = 'electronic'`));
  assert.equal(ok.affectedRows, 1);
});

test('signing freezes every Rule 16 detail, and the patient then sees it', async () => {
  const { rows } = await draftSickNote(alice.patientId, 'Lower back pain');
  const id = rows[0]!.id;
  const signed = await t.asMfa(doctor, (tx) => tx.query<{ status: string; snapshot: Record<string, any>; content_sha256: string }>(
    'select status, snapshot, content_sha256 from public.sign_sick_note($1)', [id]));
  const note = signed.rows[0]!;
  assert.equal(note.status, 'signed', 'electronic signing was switched on in the previous test');
  assert.match(note.content_sha256, /^[0-9a-f]{64}$/);
  const s = note.snapshot;
  assert.equal(s.practitioner.block_letters, 'T DOCTOR');
  assert.equal(s.practitioner.hpcsa_number, 'MP0000000');
  assert.ok(s.practitioner.qualifications);
  assert.ok(s.practice.address);
  assert.equal(s.patient.name, 'Alice Ash');
  assert.equal(s.certificate.basis, 'examination');
  assert.equal(s.certificate.diagnosis, 'Lower back pain');
  assert.ok(s.certificate.examined_at && s.certificate.issued_at && s.certificate.from_date && s.certificate.to_date);

  const mine = await t.as(alice, (tx) => tx.query('select id from public.sick_notes where id = $1', [id]));
  assert.equal(mine.rows.length, 1);
  const edit = await t.asMfa(reception, (tx) => tx.query(
    `update public.sick_notes set to_date = to_date + 30 where id = $1`, [id]));
  assert.equal(edit.affectedRows ?? 0, 0, 'a signed note cannot be edited');
  const reminder = await t.as(alice, (tx) => tx.query<{ title: string }>(
    `select title from public.reminders where related_id = $1`, [id]));
  assert.deepEqual(reminder.rows, [{ title: 'Your sick note is ready' }]);
});

test('anyone can check a serial is genuine, without seeing the diagnosis', async () => {
  const { rows: notes } = await t.sql<{ serial: string }>(`select serial from public.sick_notes where status = 'signed'`);
  const serial = notes[0]!.serial;
  const { rows } = await t.as('anon', (tx) => tx.query<Record<string, unknown>>(
    'select * from public.verify_document($1)', [serial.toLowerCase()]));
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.status, 'signed');
  assert.equal(rows[0]!.patient_initials, 'AA');
  assert.ok(!JSON.stringify(rows).includes('back pain'));
  const drafts = await t.sql<{ serial: string }>(`select serial from public.sick_notes where status = 'draft'`);
  const none = await t.as('anon', (tx) => tx.query('select * from public.verify_document($1)', [drafts.rows[0]!.serial]));
  assert.equal(none.rows.length, 0, 'drafts are not verifiable');
});

test('a voided note stays on file, marked void', async () => {
  const { rows } = await draftSickNote(alice.patientId);
  const id = rows[0]!.id;
  await t.asMfa(doctor, (tx) => tx.query('select public.sign_sick_note($1)', [id]));
  assert.match(await refused(t.asMfa(doctor, (tx) => tx.query(
    `select public.void_clinical_document('sick_note', $1, '')`, [id]))), /reason/);
  await t.asMfa(doctor, (tx) => tx.query(
    `select public.void_clinical_document('sick_note', $1, 'Wrong dates')`, [id]));
  const { rows: after } = await t.as(alice, (tx) => tx.query<{ status: string }>(
    'select status from public.sick_notes where id = $1', [id]));
  assert.deepEqual(after, [{ status: 'void' }]);
});

const draftScript = async (patientId: string, items: Array<{ medicine: string; schedule: number; words?: string }>) =>
  t.asMfa(reception, async (tx) => {
    const { rows } = await tx.query<{ id: string }>(
      `insert into public.prescriptions (patient_id, practitioner_id) values ($1, $2) returning id`,
      [patientId, practitionerId]);
    const id = rows[0]!.id;
    for (const [i, item] of items.entries()) {
      await tx.query(
        `insert into public.prescription_items (prescription_id, position, medicine, strength, quantity, quantity_words, directions, schedule)
         values ($1, $2, $3, '50 mg', '30', $4, 'One at night', $5)`,
        [id, i + 1, item.medicine, item.words ?? null, item.schedule]);
    }
    return id;
  });

test('without an accredited AES provider, every script is printed for a handwritten signature', async () => {
  const id = await draftScript(alice.patientId, [{ medicine: 'Medicine Z', schedule: 0 }]);
  const { rows } = await t.asMfa(doctor, (tx) => tx.query<{ status: string; signature_level: string }>(
    'select status, signature_level from public.issue_prescription($1)', [id]));
  assert.deepEqual(rows[0], { status: 'print_to_sign', signature_level: 'handwritten' });
});

test('with an AES provider, a Schedule 0-4 script is issued electronically, with Regulation 33 details frozen', async () => {
  await t.sql(`update public.app_settings set aes_provider = 'test-provider'`);
  const id = await draftScript(alice.patientId, [{ medicine: 'Medicine A', schedule: 3 }]);
  const { rows } = await t.asMfa(doctor, (tx) => tx.query<{ status: string; signature_level: string; snapshot: any }>(
    'select status, signature_level, snapshot from public.issue_prescription($1)', [id]));
  assert.equal(rows[0]!.status, 'signed');
  assert.equal(rows[0]!.signature_level, 'advanced_electronic');
  const p = rows[0]!.snapshot.patient;
  assert.ok(p.id_number && p.address && p.sex && Number.isInteger(p.age));
  assert.equal(rows[0]!.snapshot.items.length, 1);
  const lines = await t.asMfa(reception, (tx) => tx.query(
    `update public.prescription_items set quantity = '90' where prescription_id = $1`, [id]));
  assert.equal(lines.affectedRows ?? 0, 0, 'lines of an issued script cannot change');
});

test('a Schedule 5 or higher item means the script must be signed by hand', async () => {
  const id = await draftScript(alice.patientId, [
    { medicine: 'Medicine B', schedule: 2 }, { medicine: 'Medicine C', schedule: 5 }]);
  const { rows } = await t.asMfa(doctor, (tx) => tx.query<{ status: string; signature_level: string }>(
    'select status, signature_level from public.issue_prescription($1)', [id]));
  assert.deepEqual(rows[0], { status: 'print_to_sign', signature_level: 'handwritten' });
});

test('Schedule 6 quantities must be in words too', async () => {
  const id = await draftScript(alice.patientId, [{ medicine: 'Medicine D', schedule: 6 }]);
  assert.match(await refused(t.asMfa(doctor, (tx) => tx.query('select public.issue_prescription($1)', [id]))),
    /in words/);
  const ok = await draftScript(alice.patientId, [{ medicine: 'Medicine D', schedule: 6, words: 'thirty' }]);
  const { rows } = await t.asMfa(doctor, (tx) => tx.query<{ status: string }>(
    'select status from public.issue_prescription($1)', [ok]));
  assert.equal(rows[0]!.status, 'print_to_sign');
});

test('a script cannot be issued while the patient\'s file lacks Regulation 33 details', async () => {
  const id = await draftScript(bob.patientId, [{ medicine: 'Medicine E', schedule: 1 }]);
  assert.match(await refused(t.asMfa(doctor, (tx) => tx.query('select public.issue_prescription($1)', [id]))),
    /address/);
});

test('patients see their own issued scripts and lines, never drafts or other people\'s', async () => {
  const mine = await t.as(alice, (tx) => tx.query<{ status: string }>('select status from public.prescriptions'));
  assert.ok(mine.rows.length >= 3);
  assert.ok(mine.rows.every((r) => r.status !== 'draft'));
  const lines = await t.as(alice, (tx) => tx.query('select id from public.prescription_items'));
  assert.ok(lines.rows.length >= 3);
  const theirs = await t.as(bob, (tx) => tx.query('select id from public.prescriptions'));
  assert.equal(theirs.rows.length, 0);
});
