// No React Native imports here: tests/app checks these documents in plain Node.
import { formatDateOnly, formatDateTime } from './format';
import { env } from './env';
import { verifyQrSvg } from './verifyQr';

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

export type Signature = {
  content_sha256: string | null; status: string; void_reason: string | null;
  signature_level: 'handwritten' | 'electronic' | 'advanced_electronic' | null;
  signature_provider: string | null;
};
/** The columns the signature block needs, for select(). */
export const SIGNATURE_COLUMNS = 'status, content_sha256, void_reason, signature_level, signature_provider';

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

const DOCUMENT_NAME = { sick_note: 'medical certificate', prescription: 'prescription' } as const;

/**
 * How the document is, or will be, signed. Goes by signature_level and never by status: a cancelled
 * handwritten note was not signed electronically. `toSignWith` makes the copy the doctor takes to the provider.
 */
function signatureBlock(s: SickNoteSnapshot | PrescriptionSnapshot, sig: Signature, toSignWith?: string) {
  const name = DOCUMENT_NAME[s.kind];
  const doctor = esc(s.practitioner.block_letters);
  const how = toSignWith || sig.signature_level === 'advanced_electronic'
    ? `<p>${doctor}</p><p class="small">This ${name} is valid only as a PDF that carries the doctor's advanced electronic signature
        (${esc(toSignWith ?? sig.signature_provider)}). Open it in a PDF reader to check the signature. A printed copy is not signed.</p>`
    : sig.signature_level === 'electronic'
      ? `<p>Signed electronically by ${doctor}</p>`
      : `<p>Signature: ______________________________</p><p>${doctor}</p>
        <p class="small">This ${name} is valid only with the doctor's handwritten signature.</p>`;
  const check = env.verifyUrl
    ? `<div class="check">${verifyQrSvg(`${env.verifyUrl}/#${s.serial}`)}<p class="small">Check that this document is genuine: scan the code,
        or go to ${esc(env.verifyUrl.replace('https://', ''))} and type ${esc(s.serial)}. The fingerprint there must match.</p></div>`
    : `<p class="small">To check this document is genuine, phone the practice and quote the reference.</p>`;
  return `<div class="sign">${how}
    <p class="small">Reference ${esc(s.serial)} &middot; fingerprint ${esc((sig.content_sha256 ?? '').slice(0, 16))}</p>${check}</div>`;
}

const STYLE = `<style>
  body { font-family: sans-serif; color: #1E1747; margin: 36px; font-size: 13px; line-height: 1.5; }
  header { border-bottom: 2px solid #34379C; margin-bottom: 18px; } h1 { color: #34379C; margin: 0 0 4px; font-size: 20px; }
  header p { margin: 0; } h2 { font-size: 17px; } .small { font-size: 10px; color: #4F5867; }
  .void { color: #B42318; font-weight: bold; font-size: 16px; border: 2px solid #B42318; padding: 8px; }
  table { border-collapse: collapse; width: 100%; } td, th { border-bottom: 1px solid #D7DFE8; padding: 6px; text-align: left; vertical-align: top; }
  .sign { margin-top: 32px; page-break-inside: avoid; }
  .check { display: flex; align-items: center; gap: 12px; margin-top: 8px; } .check svg { width: 88px; height: 88px; flex: none; }
</style>`;

export function sickNoteHtml(s: SickNoteSnapshot, sig: Signature, toSignWith?: string) {
  return `<html><head><meta charset="utf-8">${STYLE}</head><body>
    ${letterhead(s)}
    ${sig.status === 'void' ? `<p class="void">CANCELLED: this certificate is no longer valid. ${esc(sig.void_reason)}</p>` : ''}
    <h2>Medical certificate</h2>
    ${sickNoteLines(s).map((line) => `<p>${esc(line)}</p>`).join('')}
    ${signatureBlock(s, sig, toSignWith)}
  </body></html>`;
}

export function prescriptionHtml(s: PrescriptionSnapshot, sig: Signature, toSignWith?: string) {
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
    ${signatureBlock(s, sig, toSignWith)}
  </body></html>`;
}
