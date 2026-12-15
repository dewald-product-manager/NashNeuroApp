// Asks the practice's server about one reference. The answer never holds a diagnosis or a medicine.
// The reference arrives after the # in the address, which browsers do not send to any web server.
const form = document.getElementById('form');
const input = document.getElementById('serial');
const result = document.getElementById('result');
const { supabaseUrl, publishableKey } = window.NNS_CHECK;

const el = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
};
const when = (iso, options) => new Date(iso).toLocaleDateString('en-ZA', { timeZone: 'Africa/Johannesburg', day: 'numeric', month: 'long', year: 'numeric', ...options });
const show = (...nodes) => {
  result.replaceChildren(...nodes);
  result.hidden = false;
};

function verdict(d) {
  const name = d.kind === 'sick_note' ? 'sick note' : 'prescription';
  if (d.status === 'void') return ['bad', `Cancelled. This ${name} is no longer valid.`, 'The doctor cancelled it after it was issued. Do not accept it.'];
  if (d.status === 'print_to_sign') return ['wait', `Issued by the practice. Valid only with the doctor's handwritten signature.`, 'Accept the signed original. A photo, a copy or a page without a signature in ink is not enough.'];
  if (d.signature_level === 'advanced_electronic') {
    return ['good', `Genuine. Signed with an advanced electronic signature.`, `The doctor signed it with ${d.signature_provider}. The signature is in the PDF: ask for the PDF itself, open it in a PDF reader and check that the signature is valid. A printed copy is not signed.`];
  }
  return ['good', 'Genuine. Signed electronically by the doctor in the practice app.', 'Compare the details and the fingerprint below with the document.'];
}

function fileCheck(d) {
  const box = el('div');
  const label = el('label', 'Compare your PDF with the one the doctor signed');
  label.htmlFor = 'file';
  const file = el('input');
  file.type = 'file';
  file.id = 'file';
  file.accept = 'application/pdf';
  const answer = el('p', 'The file stays on your device.', 'note');
  answer.setAttribute('role', 'status');
  file.addEventListener('change', async () => {
    if (!file.files[0]) return;
    const digest = await crypto.subtle.digest('SHA-256', await file.files[0].arrayBuffer());
    const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
    const same = hex === d.file_sha256;
    answer.className = same ? 'good' : 'bad';
    answer.textContent = same ? 'This is exactly the PDF the doctor signed.' : 'This is not the PDF the doctor signed, or it was changed. Do not accept it.';
  });
  box.append(label, file, answer);
  return box;
}

function render(d) {
  const [tone, title, advice] = verdict(d);
  const facts = el('dl');
  const add = (term, value) => value && facts.append(el('dt', term), el('dd', value));
  add('Reference', d.serial);
  add('Doctor', `${d.practitioner} (HPCSA ${d.hpcsa_number})`);
  add('Patient initials', d.patient_initials);
  add('Issued', when(d.issued_at, { hour: '2-digit', minute: '2-digit', hour12: false }));
  // Noon, so a date without a time never slips to the day before.
  if (d.valid_from) add('Period', `${when(`${d.valid_from}T12:00:00+02:00`)} to ${when(`${d.valid_to}T12:00:00+02:00`)}`);
  if (d.item_count) add('Medicines', `${d.item_count} on the prescription`);
  add('Fingerprint', d.fingerprint);
  show(el('h2', title, tone), el('p', advice), facts, ...(d.file_sha256 && d.status === 'signed' ? [fileCheck(d)] : []));
}

async function check() {
  const serial = input.value.trim().toUpperCase();
  if (!/^(SN|RX)-[0-9A-F]{10}$/.test(serial)) {
    return show(el('h2', 'That is not a reference from this practice', 'bad'), el('p', 'It starts with SN- or RX-, then 10 letters and numbers.'));
  }
  show(el('p', 'Checking…'));
  try {
    const answer = await fetch(`${supabaseUrl}/rest/v1/rpc/verify_document`, {
      method: 'POST',
      headers: { apikey: publishableKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_serial: serial }),
    });
    if (!answer.ok) throw new Error(String(answer.status));
    const [found] = await answer.json();
    if (found) render(found);
    else show(el('h2', 'Not found. Do not accept this document.', 'bad'), el('p', 'The practice has issued nothing with this reference. Check that you typed it correctly, then phone the practice.'));
  } catch {
    show(el('h2', 'Could not check right now', 'wait'), el('p', 'This says nothing about the document. Try again, or phone the practice.'));
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  check();
});
const fromLink = () => {
  const serial = location.hash.slice(1);
  if (!serial) return;
  input.value = serial;
  check();
};
addEventListener('hashchange', fromLink);
fromLink();
