import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';

import { Button } from '@/components/Button';
import { ConfirmButton } from '@/components/ConfirmButton';
import { ClinicalDocument } from '@/components/ClinicalDocument';
import { Checkbox, TextField } from '@/components/inputs';
import { AttachSignedPdf } from '@/components/staff/AttachSignedPdf';
import { useSigner } from '@/components/staff/useSigner';
import { Screen } from '@/components/Screen';
import { Body, Card, Chips, Heading, Loaded, Notice } from '@/components/ui';
import { openAsPdf, prescriptionHtml, printDocument, type Signature, type PrescriptionSnapshot } from '@/lib/clinicalDocs';
import { errorText, must, useLoad } from '@/lib/data';
import { openStoredFile } from '@/lib/files';
import { fullName } from '@/lib/patient';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';

type Item = {
  medicine: string; strength: string; dosage_form: string; quantity: string; quantity_words: string;
  directions: string; schedule: number; repeats: number;
};
type Script = Signature & {
  id: string; serial: string; patient_id: string; practitioner_id: string; diagnosis_disclosed: boolean; diagnosis: string | null;
  notes: string | null; snapshot: PrescriptionSnapshot | null; documents: { storage_path: string } | null;
  patients: { title: string | null; first_names: string | null; surname: string; address: string | null; id_number: string | null; date_of_birth: string | null; sex: string | null } | null;
  prescription_items: (Item & { position: number })[];
};
type Practitioner = { id: string; full_name: string; profile_id: string | null };

async function load(id: string) {
  const [script, practitioners, settings] = await Promise.all([
    must(
      supabase
        .from('prescriptions')
        .select('*, patients(title, first_names, surname, address, id_number, date_of_birth, sex), prescription_items(*), documents(storage_path)')
        .eq('id', id)
        .single(),
    ),
    must(supabase.from('practitioners').select('id, full_name, profile_id').eq('active', true).order('full_name')),
    must(supabase.from('app_settings').select('aes_provider').single()),
  ]);
  return {
    script: script as unknown as Script,
    practitioners: practitioners as Practitioner[],
    provider: (settings as { aes_provider: string | null }).aes_provider,
  };
}

const blank = (): Item => ({ medicine: '', strength: '', dosage_form: '', quantity: '', quantity_words: '', directions: '', schedule: 0, repeats: 0 });

function Draft({ script, practitioners, provider, onDone }: { script: Script; practitioners: Practitioner[]; provider: string | null; onDone: () => void }) {
  const { isDoctor, session } = useAuth();
  const signer = useSigner();
  const [practitioner, setPractitioner] = useState(script.practitioner_id);
  const [disclosed, setDisclosed] = useState(script.diagnosis_disclosed);
  const [diagnosis, setDiagnosis] = useState(script.diagnosis ?? '');
  const [notes, setNotes] = useState(script.notes ?? '');
  const [items, setItems] = useState<Item[]>(
    script.prescription_items.length
      ? [...script.prescription_items].sort((a, b) => a.position - b.position).map((i) => ({
          ...i, strength: i.strength ?? '', dosage_form: i.dosage_form ?? '', quantity_words: i.quantity_words ?? '',
        }))
      : [blank()],
  );
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const p = script.patients;
  const missing = [!p?.address && 'address', !p?.id_number && 'ID number', !p?.date_of_birth && 'date of birth', !p?.sex && 'sex'].filter(Boolean);
  const byHand = !provider || items.some((i) => i.schedule >= 5);

  const setItem = (n: number, change: Partial<Item>) => setItems((prev) => prev.map((it, i) => (i === n ? { ...it, ...change } : it)));

  const fail = (message: string): false => {
    setProblem(message);
    return false;
  };

  /** Saves the draft and its lines together; returns the version that was saved, which is the one that gets issued. */
  async function save(): Promise<string | false> {
    const lines = items.filter((i) => [i.medicine, i.strength, i.dosage_form, i.quantity, i.quantity_words, i.directions].some((v) => v.trim()));
    for (const i of lines) {
      if (!i.medicine.trim()) return fail('One line has no medicine name. Fill it in, or remove the line.');
      if (!i.quantity.trim() || !i.directions.trim()) return fail(`Give the quantity and directions for ${i.medicine}.`);
      if (i.schedule === 6 && !i.quantity_words.trim()) return fail(`${i.medicine} is Schedule 6: write the quantity in words too.`);
      if (i.schedule === 6 && i.repeats > 0) return fail(`${i.medicine} is Schedule 6 and cannot be repeated. Set repeats to 0.`);
    }
    const { data, error } = await supabase.rpc('save_prescription_draft', {
      p_id: script.id,
      p_draft: { practitioner_id: practitioner, diagnosis_disclosed: disclosed, diagnosis: disclosed ? diagnosis : null, notes },
      p_items: lines.map(({ medicine, strength, dosage_form, quantity, quantity_words, directions, schedule, repeats }) => ({
        medicine, strength, dosage_form, quantity, quantity_words, directions, schedule, repeats,
      })),
    });
    if (error) return fail(errorText(error));
    return data as string;
  }

  async function saveOnly() {
    setBusy(true);
    setProblem(null);
    if (await save()) onDone();
    setBusy(false);
  }

  async function issue() {
    setProblem(null);
    if (practitioners.find((x) => x.id === practitioner)?.profile_id !== session?.user.id) {
      return setProblem('Only the doctor named on the prescription can issue it. Choose yourself as the doctor.');
    }
    setBusy(true);
    const version = await save();
    if (!version) return setBusy(false);
    const wrong = await signer.confirm('Confirm it is you to issue this prescription');
    if (wrong) {
      setBusy(false);
      return setProblem(wrong);
    }
    const { error } = await supabase.rpc('issue_prescription', { p_id: script.id, p_version: version });
    setBusy(false);
    if (error) return setProblem(errorText(error));
    onDone();
  }

  return (
    <>
      {missing.length ? (
        <Notice tone="warning">{`The patient file needs the ${missing.join(', ')} before a prescription can be issued (Regulation 33).`}</Notice>
      ) : null}
      <Heading>Doctor</Heading>
      <Chips label="Doctor" options={practitioners.map((x) => ({ value: x.id, label: x.full_name }))} value={practitioner} onChange={setPractitioner} />
      <Heading>Medicines</Heading>
      {items.map((it, n) => (
        <Card key={n}>
          <TextField id={`m${n}`} label="Medicine" value={it.medicine} onChangeText={(v) => setItem(n, { medicine: v })} maxLength={200} />
          <TextField id={`s${n}`} label="Strength" placeholder="e.g. 50 mg" value={it.strength} onChangeText={(v) => setItem(n, { strength: v })} maxLength={60} />
          <TextField id={`f${n}`} label="Form" placeholder="e.g. tablets" value={it.dosage_form} onChangeText={(v) => setItem(n, { dosage_form: v })} maxLength={60} />
          <TextField id={`q${n}`} label="Quantity" value={it.quantity} onChangeText={(v) => setItem(n, { quantity: v })} maxLength={40} />
          {it.schedule === 6 ? <TextField id={`w${n}`} label="Quantity in words (Schedule 6)" value={it.quantity_words} onChangeText={(v) => setItem(n, { quantity_words: v })} maxLength={120} /> : null}
          <TextField id={`d${n}`} label="Directions" value={it.directions} onChangeText={(v) => setItem(n, { directions: v })} multiline maxLength={300} />
          <Body muted>Schedule</Body>
          <Chips label="Schedule" options={[0, 1, 2, 3, 4, 5, 6, 7, 8].map((x) => ({ value: String(x), label: x === 0 ? 'None' : `S${x}` }))}
            value={String(it.schedule)} onChange={(v) => setItem(n, { schedule: Number(v) })} />
          <Body muted>Repeats</Body>
          <Chips label="Repeats" options={[0, 1, 2, 3, 5, 11].map((x) => ({ value: String(x), label: String(x) }))}
            value={String(it.repeats)} onChange={(v) => setItem(n, { repeats: Number(v) })} />
          {items.length > 1 ? <Button label="Remove this medicine" variant="secondary" onPress={() => setItems((prev) => prev.filter((_, i) => i !== n))} /> : null}
        </Card>
      ))}
      <Button label="Add a medicine" variant="secondary" onPress={() => setItems((prev) => [...prev, blank()])} />
      <Checkbox label="The patient agreed that the diagnosis may appear on the script" checked={disclosed} onChange={setDisclosed} />
      {disclosed ? <TextField id="dx" label="Diagnosis" value={diagnosis} onChangeText={setDiagnosis} maxLength={300} /> : null}
      <TextField id="notes" label="Note to the pharmacist (optional)" value={notes} onChangeText={setNotes} multiline maxLength={500} />
      <Notice tone="info">
        {byHand
          ? `${provider ? 'This script has a Schedule 5 or higher medicine' : 'The practice has no accredited electronic signature yet'}, so you print it and sign by hand. The patient is told to collect it.`
          : `After issuing, print it and sign by hand, or sign the PDF with ${provider} and add it here.`}
      </Notice>
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      <Button label="Save draft" variant="secondary" onPress={saveOnly} busy={busy} />
      {isDoctor ? signer.field : null}
      {isDoctor ? <Button label="Issue" onPress={issue} busy={busy} /> : <Body muted>The doctor issues prescriptions.</Body>}
      <ConfirmButton label="Throw this draft away" question="The draft is deleted and cannot be brought back." confirmLabel="Throw it away" variant="danger"
        onConfirm={async () => {
          const { error } = await supabase.rpc('discard_draft', { p_kind: 'prescription', p_id: script.id });
          if (error) setProblem(errorText(error));
          else router.back();
        }} />
    </>
  );
}

export default function IssuePrescription() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isDoctor } = useAuth();
  const { data, loading, error, reload } = useLoad(() => load(id), id);
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const script = data?.script;

  const run = (task: () => Promise<void>) => {
    setProblem(null);
    task().catch((e) => setProblem(errorText(e)));
  };

  async function voidScript() {
    const { error: e } = await supabase.rpc('void_clinical_document', { p_kind: 'prescription', p_id: id, p_reason: reason.trim() });
    if (e) return setProblem(errorText(e));
    reload();
  }

  return (
    <Screen underHeader>
      <Loaded loading={loading} error={error}>
        {script?.patients ? <Body muted>{`For ${fullName(script.patients)} · ${script.serial}`}</Body> : null}
        {script && data && script.status === 'draft' ? (
          <Draft script={script} practitioners={data.practitioners} provider={data.provider} onDone={reload} />
        ) : script?.snapshot ? (
          <>
            <ClinicalDocument snapshot={script.snapshot} signature={script} />
            {problem ? <Notice tone="error">{problem}</Notice> : null}
            {script.status === 'print_to_sign' ? (
              <Button label="Print for signing" onPress={() => run(() => printDocument(prescriptionHtml(script.snapshot!, script)))} />
            ) : null}
            <Button
              label={script.documents ? 'Open the signed PDF' : 'Open as PDF'}
              variant={script.status === 'print_to_sign' ? 'secondary' : 'primary'}
              onPress={() => run(() => (script.documents
                ? openStoredFile(script.documents.storage_path, 'application/pdf', `Prescription ${script.serial}`)
                : openAsPdf(prescriptionHtml(script.snapshot!, script), `Prescription ${script.serial}`)))}
            />
            {script.status === 'print_to_sign' ? (
              <Body muted>Give the patient the signed original. A pharmacy needs the original for Schedule 5 and higher.</Body>
            ) : null}
            {isDoctor && script.status === 'print_to_sign' && data?.provider && script.snapshot.items.every((i) => i.schedule <= 4) ? (
              <AttachSignedPdf
                kind="prescription" id={script.id} patientId={script.patient_id} title={`Prescription ${script.serial}`} provider={data.provider}
                html={prescriptionHtml(script.snapshot, script, data.provider)} onDone={reload}
              />
            ) : null}
            {isDoctor && script.status !== 'void' ? (
              <>
                <TextField id="reason" label="Reason for cancelling" value={reason} onChangeText={setReason} maxLength={200} />
                <Button label="Cancel this prescription" variant="danger" onPress={voidScript} disabled={!reason.trim()} />
              </>
            ) : null}
            <Button label="Back to the patient" variant="secondary" onPress={() => router.back()} />
          </>
        ) : null}
      </Loaded>
    </Screen>
  );
}
