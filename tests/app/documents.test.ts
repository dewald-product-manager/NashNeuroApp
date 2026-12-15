import { test } from 'node:test';
import assert from 'node:assert/strict';
import './resolve.ts';
import type { PrescriptionSnapshot, SickNoteSnapshot, Signature } from '../../src/lib/clinicalHtml';

process.env.EXPO_PUBLIC_API_URL = 'https://app.example.com/';
const { sickNoteHtml, prescriptionHtml } = await import('../../src/lib/clinicalHtml');
const { isSignedPdf } = await import('../../src/lib/signedPdf');
const { typedToIso, typeDate, toIsoDate, toIsoTime, todayIso } = await import('../../src/lib/format');
const { checkField } = await import('../../src/forms/field-rules.js');

const people = {
  practitioner: { name: 'Dr T', block_letters: 'T DOCTOR', qualifications: 'MBChB', hpcsa_number: 'MP0000000', practice_number: null },
  practice: { name: 'Practice', address: '1 Street', phone: null, email: null },
};
const note: SickNoteSnapshot = {
  ...people, kind: 'sick_note', serial: 'SN-0123456789', patient: { name: 'A <b>Ash</b>', id_number: null },
  certificate: { employer_number: null, examined_at: '2026-12-15T08:00:00Z', basis: 'examination', diagnosis: null, fitness: 'unfit', from_date: '2026-12-15', to_date: '2026-12-17', issued_at: '2026-12-15T08:05:00Z' },
};
const script: PrescriptionSnapshot = {
  ...people, kind: 'prescription', serial: 'RX-0123456789', patient: { name: 'A Ash', id_number: '1', address: '2 Street', age: 40, sex: 'female' },
  diagnosis: null, notes: null, issued_at: '2026-12-15T08:05:00Z', items: [],
};
const signed = (signature_level: Signature['signature_level'], status = 'print_to_sign'): Signature => ({
  signature_level, status, content_sha256: 'abcdef0123456789ffff', void_reason: null, signature_provider: signature_level === 'advanced_electronic' ? 'TrustFactory' : null,
});

test('a document signed by hand has a line to sign on, and never claims an electronic signature', () => {
  for (const [html, name] of [[sickNoteHtml(note, signed('handwritten')), 'medical certificate'], [prescriptionHtml(script, signed('handwritten')), 'prescription']] as const) {
    assert.match(html, /Signature: _+/);
    assert.match(html, new RegExp(`This ${name} is valid only with the doctor's handwritten signature`));
    assert.doesNotMatch(html, /electronic/i);
  }
  assert.doesNotMatch(sickNoteHtml(note, signed('handwritten', 'void')), /electronic/i, 'nor once cancelled');
});

test('the copy for an accredited provider says where its signature is, and has no line for a pen', () => {
  for (const html of [prescriptionHtml(script, signed('handwritten'), 'TrustFactory'), prescriptionHtml(script, signed('advanced_electronic', 'signed'))]) {
    assert.match(html, /advanced electronic signature\s+\(TrustFactory\)/);
    assert.doesNotMatch(html, /Signature: _/);
  }
});

test('documents carry the reference, a fingerprint and a code to check them, and escape what people typed', () => {
  const html = sickNoteHtml(note, signed('electronic', 'signed'));
  assert.match(html, /Signed electronically by T DOCTOR/);
  assert.match(html, /SN-0123456789/);
  assert.match(html, /fingerprint abcdef0123456789</);
  assert.match(html, /<svg/);
  assert.match(html, /app\.example\.com\/check/);
  assert.doesNotMatch(html, /<b>Ash/);
});

test('only a PDF with a signature in it passes as signed', () => {
  const bytes = (s: string) => new TextEncoder().encode(s);
  assert.equal(isSignedPdf(bytes('%PDF-1.7 ... /Type /Sig /ByteRange [0 1 2 3] /Contents <00>')), true);
  assert.equal(isSignedPdf(bytes('%PDF-1.7 /Contents 4 0 R')), false);
  assert.equal(isSignedPdf(bytes('not a pdf /ByteRange /Contents')), false);
});

test('every date the forms accept is kept, and typing on a number keyboard puts the slashes in', () => {
  for (const typed of ['27 / 03 / 1985', '27031985', '1985-03-27', '27-3-1985', '27.03.1985']) {
    assert.equal(checkField('dob', typed), '', typed);
    assert.equal(typedToIso(typed), '1985-03-27', typed);
  }
  assert.equal(typedToIso('31 / 02 / 2020'), null);
  const type = (keys: string) => [...keys].reduce((v, k) => typeDate(v + k, v), '');
  assert.equal(type('27031985'), '27 / 03 / 1985');
  assert.equal(typedToIso(type('1/3/1985')), '1985-03-01');
  assert.equal(typeDate('1985-03-27', ''), '27 / 03 / 1985');
  let v = type('27031985');
  while (v) {
    const shorter = typeDate(v.slice(0, -1), v);
    assert.ok(shorter.length < v.length, 'deleting always gets to the start');
    v = shorter;
  }
});

test('dates are the practice\'s own, whatever the device thinks', () => {
  assert.equal(toIsoDate('2026-12-14T22:30:00Z'), '2026-12-15');
  assert.equal(toIsoTime('2026-12-14T22:30:00Z'), '00:30');
  assert.match(todayIso(), /^\d{4}-\d{2}-\d{2}$/);
});
