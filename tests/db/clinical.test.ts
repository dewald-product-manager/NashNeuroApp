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
  assert.match(await refused(t.asMfa(reception, (tx) => tx.query('select public.sign_sick_note($1, (select updated_at from public.sick_notes where id = $1))', [id]))),
    /Only the doctor/);
  assert.match(await refused(t.as(doctor, (tx) => tx.query('select public.sign_sick_note($1, (select updated_at from public.sick_notes where id = $1))', [id]))),
    /Only the doctor/);
  assert.match(await refused(t.asMfa(otherDoctor, (tx) => tx.query('select public.sign_sick_note($1, (select updated_at from public.sick_notes where id = $1))', [id]))),
    /only sign as yourself/);
  const forged = await refused(t.asMfa(reception, (tx) => tx.query(
    `update public.sick_notes set status = 'signed' where id = $1`, [id])));
  assert.match(forged, /row-level security/, 'staff cannot mark a note signed themselves');
});

test('until the practice decides otherwise, a sick note is printed for a handwritten signature', async () => {
  const { rows } = await draftSickNote(alice.patientId);
  const { rows: signed } = await t.asMfa(doctor, (tx) => tx.query<{ status: string; signature_level: string }>(
    'select status, signature_level from public.sign_sick_note($1, (select updated_at from public.sick_notes where id = $1))', [rows[0]!.id]));
  assert.deepEqual(signed[0], { status: 'print_to_sign', signature_level: 'handwritten' });
  const reminder = await t.as(alice, (tx) => tx.query<{ body: string }>(
    'select body from public.reminders where related_id = $1', [rows[0]!.id]));
  assert.match(reminder.rows[0]!.body, /Collect the signed original/);
});

test('only an admin switches on electronic signing of sick notes or names an accredited AES provider', async () => {
  const byDoctor = await t.asMfa(doctor, (tx) => tx.query(`update public.app_settings set sick_note_signing = 'electronic'`));
  assert.equal(byDoctor.affectedRows ?? 0, 0);
  const aes = await refused(t.asMfa(admin, (tx) => tx.query(`update public.app_settings set aes_provider = 'fake'`)));
  assert.match(aes, /app_settings_aes_provider/, 'only the accredited providers');
  const ok = await t.asMfa(admin, (tx) => tx.query(`update public.app_settings set sick_note_signing = 'electronic'`));
  assert.equal(ok.affectedRows, 1);
});

test('signing freezes every Rule 16 detail, and the patient then sees it', async () => {
  const { rows } = await draftSickNote(alice.patientId, 'Lower back pain');
  const id = rows[0]!.id;
  const signed = await t.asMfa(doctor, (tx) => tx.query<{ status: string; snapshot: Record<string, any>; content_sha256: string }>(
    'select status, snapshot, content_sha256 from public.sign_sick_note($1, (select updated_at from public.sick_notes where id = $1))', [id]));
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
  await t.asMfa(doctor, (tx) => tx.query('select public.sign_sick_note($1, (select updated_at from public.sick_notes where id = $1))', [id]));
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
    await tx.query('select public.save_prescription_draft($1, $2, $3)', [
      id, JSON.stringify({ practitioner_id: practitionerId }),
      JSON.stringify(items.map((i) => ({ medicine: i.medicine, strength: '50 mg', quantity: '30', quantity_words: i.words, directions: 'One at night', schedule: i.schedule }))),
    ]);
    return id;
  });

test('without an accredited AES provider, every script is printed for a handwritten signature', async () => {
  const id = await draftScript(alice.patientId, [{ medicine: 'Medicine Z', schedule: 0 }]);
  const { rows } = await t.asMfa(doctor, (tx) => tx.query<{ status: string; signature_level: string }>(
    'select status, signature_level from public.issue_prescription($1, (select updated_at from public.prescriptions where id = $1))', [id]));
  assert.deepEqual(rows[0], { status: 'print_to_sign', signature_level: 'handwritten' });
});

test('signing needs a code typed in the last ten minutes', async () => {
  const { rows } = await draftSickNote(alice.patientId);
  const old = await refused(t.asMfa(doctor, (tx) => tx.query('select public.sign_sick_note($1, (select updated_at from public.sick_notes where id = $1))', [rows[0]!.id]), { codeMinutesAgo: 11 }));
  assert.match(old, /new code/);
  await t.asMfa(doctor, (tx) => tx.query('select public.sign_sick_note($1, (select updated_at from public.sick_notes where id = $1))', [rows[0]!.id]), { codeMinutesAgo: 9 });
  const script = await draftScript(alice.patientId, [{ medicine: 'Medicine Y', schedule: 1 }]);
  assert.match(await refused(t.asMfa(doctor, (tx) => tx.query('select public.issue_prescription($1, (select updated_at from public.prescriptions where id = $1))', [script]), { codeMinutesAgo: 60 })), /new code/);
});

const SHA = 'ab'.repeat(32);
const uploadPdf = async (who: Person, patientId: string, kind: string, mime = 'application/pdf') => (await t.asMfa(who, (tx) => tx.query<{ id: string }>(
  `insert into public.documents (patient_id, direction, category, title, storage_path, mime_type, size_bytes, status, clinician_hold)
   values ($1, 'to_patient', $2, 'Signed copy', 'practice/' || gen_random_uuid(), $3, 100, 'available', true) returning id`,
  [patientId, kind, mime]))).rows[0]!.id;
const attach = (who: Person, kind: string, id: string, doc: string, sha: string | null = SHA) => t.asMfa(who, (tx) => tx.query(
  'select public.attach_signed_pdf($1, $2, $3, $4)', [kind, id, doc, sha]));

test('naming an AES provider signs nothing: a script becomes advanced electronic only with the signed PDF attached', async () => {
  const id = await draftScript(alice.patientId, [{ medicine: 'Medicine A', schedule: 3 }]);
  const pdf = await uploadPdf(doctor, alice.patientId, 'prescription');
  assert.match(await refused(attach(doctor, 'prescription', id, pdf)), /provider in Settings/);

  await t.asMfa(admin, (tx) => tx.query(`update public.app_settings set aes_provider = 'TrustFactory'`));
  assert.match(await refused(attach(doctor, 'prescription', id, pdf)), /waiting for a signature/, 'a draft cannot have one');
  const { rows } = await t.asMfa(doctor, (tx) => tx.query<{ status: string; signature_level: string; snapshot: any }>(
    'select status, signature_level, snapshot from public.issue_prescription($1, (select updated_at from public.prescriptions where id = $1))', [id]));
  assert.equal(rows[0]!.status, 'print_to_sign');
  assert.equal(rows[0]!.signature_level, 'handwritten');
  const p = rows[0]!.snapshot.patient;
  assert.ok(p.id_number && p.address && p.sex && Number.isInteger(p.age));
  assert.equal(rows[0]!.snapshot.items.length, 1);
  const lines = await refused(t.asMfa(reception, (tx) => tx.query(
    `update public.prescription_items set quantity = '90' where prescription_id = $1`, [id])));
  assert.match(lines, /permission denied/, 'lines of an issued script cannot change');

  const hidden = await t.as(alice, (tx) => tx.query('select id from public.documents where id = $1', [pdf]));
  assert.equal(hidden.rows.length, 0, 'the upload stays hidden until it is attached');
  assert.match(await refused(attach(reception, 'prescription', id, pdf)), /Only the doctor/);
  assert.match(await refused(attach(doctor, 'prescription', id, pdf, null)), /prescription_aes_has_file/);
  assert.match(await refused(attach(doctor, 'prescription', id, await uploadPdf(doctor, bob.patientId, 'prescription'))), /does not belong/);
  assert.match(await refused(attach(doctor, 'prescription', id, await uploadPdf(reception, alice.patientId, 'prescription'))), /does not belong/);
  assert.match(await refused(attach(doctor, 'prescription', id, await uploadPdf(doctor, alice.patientId, 'prescription', 'image/png'))), /does not belong/);

  await attach(doctor, 'prescription', id, pdf);
  const mine = await t.as(alice, (tx) => tx.query(
    `select r.status, r.signature_level, r.signature_provider, d.id as file from public.prescriptions r
     join public.documents d on d.id = r.signed_document_id where r.id = $1`, [id]));
  assert.deepEqual(mine.rows, [{ status: 'signed', signature_level: 'advanced_electronic', signature_provider: 'TrustFactory', file: pdf }]);
  const reminder = await t.as(alice, (tx) => tx.query<{ title: string }>(
    'select title from public.reminders where related_id = $1 and dismissed_at is null', [id]));
  assert.deepEqual(reminder.rows, [{ title: 'Your signed prescription is in the app' }]);

  const { rows: s } = await t.sql<{ serial: string }>('select serial from public.prescriptions where id = $1', [id]);
  const check = await t.as('anon', (tx) => tx.query<Record<string, unknown>>('select * from public.verify_document($1)', [s[0]!.serial]));
  assert.equal(check.rows[0]!.file_sha256, SHA);
  assert.match(String(check.rows[0]!.fingerprint), /^[0-9a-f]{16}$/);
  assert.ok(!JSON.stringify(check.rows).includes('Medicine A'));

  await t.asMfa(doctor, (tx) => tx.query(`select public.void_clinical_document('prescription', $1, 'Wrong dose')`, [id]));
  const gone = await t.as(alice, (tx) => tx.query('select id from public.documents where id = $1', [pdf]));
  assert.equal(gone.rows.length, 0, 'the signed PDF of a cancelled script is withdrawn');
});

test('every signature leaves evidence nobody can change', async () => {
  const { rows } = await t.asMfa(reception, (tx) => tx.query<Record<string, unknown>>(
    `select action, signature_level, provider, file_sha256, signer, hpcsa_number, session_id, ip, user_agent, second_step_at is not null as code
     from public.signing_events where kind = 'prescription' and document_id =
       (select id from public.prescriptions where signature_provider is not null) order by id`));
  assert.deepEqual(rows.map((r) => r.action), ['issued', 'signed_pdf_attached', 'cancelled']);
  assert.deepEqual(rows[1], {
    action: 'signed_pdf_attached', signature_level: 'advanced_electronic', provider: 'TrustFactory', file_sha256: SHA,
    signer: doctor.id, hpcsa_number: 'MP0000000', session_id: 'test-session', ip: '203.0.113.7', user_agent: 'test-app', code: true });
  assert.match(await refused(t.asMfa(admin, (tx) => tx.query('delete from public.signing_events'))), /permission denied/);
  assert.match(await refused(t.sql('delete from public.signing_events')), /cannot be changed/);
  const patient = await t.as(alice, (tx) => tx.query('select id from public.signing_events'));
  assert.equal(patient.rows.length, 0);
});

test('a Schedule 5 or higher item means the script must be signed by hand', async () => {
  const id = await draftScript(alice.patientId, [
    { medicine: 'Medicine B', schedule: 2 }, { medicine: 'Medicine C', schedule: 5 }]);
  const { rows } = await t.asMfa(doctor, (tx) => tx.query<{ status: string; signature_level: string }>(
    'select status, signature_level from public.issue_prescription($1, (select updated_at from public.prescriptions where id = $1))', [id]));
  assert.deepEqual(rows[0], { status: 'print_to_sign', signature_level: 'handwritten' });
  assert.match(await refused(attach(doctor, 'prescription', id, await uploadPdf(doctor, alice.patientId, 'prescription'))), /by hand/);
});

test('Schedule 6 quantities must be in words too', async () => {
  const id = await draftScript(alice.patientId, [{ medicine: 'Medicine D', schedule: 6 }]);
  assert.match(await refused(t.asMfa(doctor, (tx) => tx.query('select public.issue_prescription($1, (select updated_at from public.prescriptions where id = $1))', [id]))),
    /in words/);
  const ok = await draftScript(alice.patientId, [{ medicine: 'Medicine D', schedule: 6, words: 'thirty' }]);
  const { rows } = await t.asMfa(doctor, (tx) => tx.query<{ status: string }>(
    'select status from public.issue_prescription($1, (select updated_at from public.prescriptions where id = $1))', [ok]));
  assert.equal(rows[0]!.status, 'print_to_sign');
});

test('a script cannot be issued while the patient\'s file lacks Regulation 33 details', async () => {
  const id = await draftScript(bob.patientId, [{ medicine: 'Medicine E', schedule: 1 }]);
  assert.match(await refused(t.asMfa(doctor, (tx) => tx.query('select public.issue_prescription($1, (select updated_at from public.prescriptions where id = $1))', [id]))),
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
