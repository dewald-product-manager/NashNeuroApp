import { Platform } from 'react-native';
import * as Print from 'expo-print';
import { Directory, File, Paths } from 'expo-file-system';

import { formatDateOnly, formatDateTime } from './format';
import { openLocalFile } from './files';

// What sign_sick_note() and issue_prescription() freeze at the moment of signing.
// The app only ever shows this snapshot, never the editable draft.
type PractitionerBlock = {
  practitioner: { name: string; block_letters: string; qualifications: string; hpcsa_number: string; practice_number: string | null };
  practice: { name: string; address: string; phone: string | null; email: string | null };
};

export type SickNoteSnapshot = PractitionerBlock & {
  kind: 'sick_note';
  serial: string;
  patient: { name: string; id_number: string | null };
  certificate: {
    employer_number: string | null; examined_at: string; basis: 'examination' | 'patient_report';
    diagnosis: string | null; fitness: 'unfit' | 'light_duties'; from_date: string; to_date: string; issued_at: string;
  };
};

export type PrescriptionItem = {
  medicine: string; strength: string | null; dosage_form: string | null; quantity: string;
  quantity_words: string | null; directions: string; schedule: number; repeats: number;
};

export type PrescriptionSnapshot = PractitionerBlock & {
  kind: 'prescription';
  serial: string;
  patient: { name: string; id_number: string; address: string; age: number; sex: string };
  diagnosis: string | null;
  notes: string | null;
  items: PrescriptionItem[];
  issued_at: string;
};

export type Signature = { content_sha256: string | null; status: string; void_reason: string | null };

/** The sentences of a sick note, in the order HPCSA Ethical Rule 16 lists them. */
export function sickNoteLines(s: SickNoteSnapshot): string[] {
  const c = s.certificate;
  return [
    c.basis === 'examination'
      ? `I examined ${s.patient.name}${s.patient.id_number ? ` (ID ${s.patient.id_number})` : ''} on ${formatDateTime(c.examined_at)}.`
      : `I did not examine ${s.patient.name}${s.patient.id_number ? ` (ID ${s.patient.id_number})` : ''}. This certificate is based on what the patient told me on ${formatDateTime(c.examined_at)}.`,
    c.fitness === 'unfit'
      ? `In my opinion the patient is unfit for work from ${formatDateOnly(c.from_date)} to ${formatDateOnly(c.to_date)}, both days included.`
      : `In my opinion the patient is fit for light duties only from ${formatDateOnly(c.from_date)} to ${formatDateOnly(c.to_date)}, both days included.`,
    ...(c.diagnosis ? [`Diagnosis, given with the patient's consent: ${c.diagnosis}.`] : []),
    ...(c.employer_number ? [`Employee number: ${c.employer_number}.`] : []),
    `Issued on ${formatDateTime(c.issued_at)}.`,
  ];
}

export const scheduleNote = (item: PrescriptionItem) => (item.schedule > 0 ? `Schedule ${item.schedule}` : 'Unscheduled');

const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);

function letterhead(s: PractitionerBlock) {
  const p = s.practitioner;
  return `
    <header>
      <h1>${esc(p.name)}</h1>
      <p>${esc(p.qualifications)}</p>
      <p>HPCSA ${esc(p.hpcsa_number)}${p.practice_number ? ` &middot; Practice number ${esc(p.practice_number)}` : ''}</p>
      <p>${esc(s.practice.address)}${s.practice.phone ? ` &middot; ${esc(s.practice.phone)}` : ''}</p>
    </header>`;
}

function signatureBlock(s: PractitionerBlock, serial: string, sig: Signature, handwritten: boolean) {
  if (handwritten) {
    return `<div class="sign"><p>Signature: ______________________________</p><p>${esc(s.practitioner.block_letters)}</p>
      <p class="small">Reference ${esc(serial)}. This prescription is valid only with the doctor's handwritten signature.</p></div>`;
  }
  return `<div class="sign"><p>Signed electronically by ${esc(s.practitioner.block_letters)}</p>
    <p class="small">Reference ${esc(serial)} &middot; content fingerprint (SHA-256) ${esc(sig.content_sha256 ?? '')}</p>
    <p class="small">To check this document is genuine, contact the practice and quote the reference.</p></div>`;
}

const STYLE = `<style>
  body { font-family: sans-serif; color: #1E1747; margin: 36px; font-size: 13px; line-height: 1.5; }
  header { border-bottom: 2px solid #34379C; margin-bottom: 18px; } h1 { color: #34379C; margin: 0 0 4px; font-size: 20px; }
  header p { margin: 0; } h2 { font-size: 17px; } .small { font-size: 10px; color: #4F5867; }
  .void { color: #B42318; font-weight: bold; font-size: 16px; border: 2px solid #B42318; padding: 8px; }
  table { border-collapse: collapse; width: 100%; } td, th { border-bottom: 1px solid #D7DFE8; padding: 6px; text-align: left; vertical-align: top; }
  .sign { margin-top: 32px; }
</style>`;

export function sickNoteHtml(s: SickNoteSnapshot, sig: Signature) {
  return `<html><head><meta charset="utf-8">${STYLE}</head><body>
    ${letterhead(s)}
    ${sig.status === 'void' ? `<p class="void">CANCELLED: this certificate is no longer valid. ${esc(sig.void_reason)}</p>` : ''}
    <h2>Medical certificate</h2>
    ${sickNoteLines(s).map((line) => `<p>${esc(line)}</p>`).join('')}
    ${signatureBlock(s, s.serial, sig, false)}
  </body></html>`;
}

export function prescriptionHtml(s: PrescriptionSnapshot, sig: Signature) {
  const handwritten = sig.status === 'print_to_sign';
  const rows = s.items.map((i) => `<tr><td><b>${esc(i.medicine)}</b> ${esc(i.strength)} ${esc(i.dosage_form)}<br>${esc(i.directions)}</td>
    <td>${esc(i.quantity)}${i.quantity_words ? ` (${esc(i.quantity_words)})` : ''}</td><td>${i.repeats ? `${i.repeats} repeat(s)` : 'No repeats'}</td>
    <td>${esc(scheduleNote(i))}</td></tr>`).join('');
  return `<html><head><meta charset="utf-8">${STYLE}</head><body>
    ${letterhead(s)}
    ${sig.status === 'void' ? `<p class="void">CANCELLED: this prescription is no longer valid. ${esc(sig.void_reason)}</p>` : ''}
    <h2>Prescription</h2>
    <p>${esc(s.patient.name)} &middot; ID ${esc(s.patient.id_number)} &middot; ${esc(s.patient.age)} years &middot; ${esc(s.patient.sex)}<br>${esc(s.patient.address)}</p>
    <p>Date: ${esc(formatDateTime(s.issued_at))}</p>
    ${s.diagnosis ? `<p>Diagnosis: ${esc(s.diagnosis)}</p>` : ''}
    <table><tr><th>Medicine and directions</th><th>Quantity</th><th>Repeats</th><th>Schedule</th></tr>${rows}</table>
    ${s.notes ? `<p>${esc(s.notes)}</p>` : ''}
    ${signatureBlock(s, s.serial, sig, handwritten)}
  </body></html>`;
}

/** Makes a PDF on the phone (nothing leaves it) and opens it to view, save or share. */
export async function openAsPdf(html: string, title: string) {
  if (Platform.OS === 'web') {
    await Print.printAsync({ html });
    return;
  }
  const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 });
  // Keep it with the other viewed files, which are cleared at the next start and at sign-out.
  const folder = new Directory(Paths.cache, 'nns-view');
  if (!folder.exists) folder.create({ intermediates: true });
  const file = new File(uri);
  file.moveSync(folder);
  await openLocalFile(file.uri, 'application/pdf', title);
}
