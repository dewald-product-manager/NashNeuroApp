import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { Button } from '@/components/Button';
import { ConfirmButton } from '@/components/ConfirmButton';
import { ClinicalDocument } from '@/components/ClinicalDocument';
import { Checkbox, DateField, TextField } from '@/components/inputs';
import { AttachSignedPdf } from '@/components/staff/AttachSignedPdf';
import { useSigner } from '@/components/staff/useSigner';
import { Screen } from '@/components/Screen';
import { Body, Chips, Heading, Loaded, Notice } from '@/components/ui';
import { openAsPdf, printDocument, sickNoteHtml, type Signature, type SickNoteSnapshot } from '@/lib/clinicalDocs';
import { errorText, must, useLoad } from '@/lib/data';
import { openStoredFile } from '@/lib/files';
import { isoToTyped, toIsoDate, toIsoTime, typedToIso } from '@/lib/format';
import { fullName } from '@/lib/patient';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import { spacing } from '@/theme';

type Note = Signature & {
  id: string; serial: string; patient_id: string; practitioner_id: string; employer_number: string | null; examined_at: string;
  basis: 'examination' | 'patient_report'; diagnosis_disclosed: boolean; diagnosis_lay: string | null; fitness: 'unfit' | 'light_duties';
  from_date: string; to_date: string; snapshot: SickNoteSnapshot | null;
  documents: { storage_path: string } | null;
  patients: { title: string | null; first_names: string | null; surname: string } | null;
};
type Practitioner = { id: string; full_name: string; profile_id: string | null };

async function load(id: string) {
  const [note, practitioners, settings] = await Promise.all([
    must(supabase.from('sick_notes').select('*, patients(title, first_names, surname), documents(storage_path)').eq('id', id).single()),
    must(supabase.from('practitioners').select('id, full_name, profile_id').eq('active', true).order('full_name')),
    must(supabase.from('app_settings').select('sick_note_signing, aes_provider').single()),
  ]);
  const { sick_note_signing, aes_provider } = settings as { sick_note_signing: string; aes_provider: string | null };
  return { note: note as unknown as Note, practitioners: practitioners as Practitioner[], esign: sick_note_signing === 'electronic', provider: aes_provider };
}

function Draft({ note, practitioners, esign, provider, onDone }: { note: Note; practitioners: Practitioner[]; esign: boolean; provider: string | null; onDone: () => void }) {
  const { isDoctor, session } = useAuth();
  const signer = useSigner();
  const [v, setV] = useState({
    practitioner: note.practitioner_id,
    examinedDate: isoToTyped(toIsoDate(note.examined_at)),
    examinedTime: toIsoTime(note.examined_at),
    basis: note.basis,
    fitness: note.fitness,
    from: isoToTyped(note.from_date),
    to: isoToTyped(note.to_date),
    disclosed: note.diagnosis_disclosed,
    diagnosis: note.diagnosis_lay ?? '',
    employer: note.employer_number ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const set = <K extends keyof typeof v>(k: K) => (value: (typeof v)[K]) => setV((prev) => ({ ...prev, [k]: value }));

  const fail = (message: string): false => {
    setProblem(message);
    return false;
  };

  /** Returns the version that was saved, which is the one that gets signed. */
  async function save(): Promise<string | false> {
    const examinedIso = typedToIso(v.examinedDate);
    const from = typedToIso(v.from);
    const to = typedToIso(v.to);
    if (!examinedIso || !/^([01]?\d|2[0-3]):[0-5]\d$/.test(v.examinedTime.trim())) return fail('Enter the examination date as DD / MM / YYYY and the time as HH:MM.');
    if (!from || !to) return fail('Enter both dates of the period as DD / MM / YYYY.');
    if (to < from) return fail('The last day cannot be before the first day.');
    if (v.disclosed && !v.diagnosis.trim()) return fail('Write the diagnosis in plain words, or untick the consent box.');
    const [hh, mm] = v.examinedTime.trim().split(':');
    const { data, error } = await supabase.from('sick_notes').update({
      practitioner_id: v.practitioner,
      examined_at: new Date(`${examinedIso}T${hh!.padStart(2, '0')}:${mm}:00+02:00`).toISOString(),
      basis: v.basis,
      fitness: v.fitness,
      from_date: from,
      to_date: to,
      diagnosis_disclosed: v.disclosed,
      diagnosis_lay: v.disclosed ? v.diagnosis.trim() : null,
      employer_number: v.employer.trim() || null,
    }).eq('id', note.id).eq('status', 'draft').select('updated_at').maybeSingle();
    if (error) return fail(errorText(error));
    if (!data) return fail('This note is no longer a draft. Go back and open it again.');
    return (data as { updated_at: string }).updated_at;
  }

  async function saveOnly() {
    setBusy(true);
    setProblem(null);
    if (await save()) onDone();
    setBusy(false);
  }

  async function sign() {
    setProblem(null);
    const mine = practitioners.find((p) => p.id === v.practitioner)?.profile_id === session?.user.id;
    if (!mine) return setProblem('Only the doctor named on the note can sign it. Choose yourself as the doctor.');
    setBusy(true);
    const version = await save();
    if (!version) return setBusy(false);
    const wrong = await signer.confirm('Confirm it is you to sign this sick note');
    if (wrong) {
      setBusy(false);
      return setProblem(wrong);
    }
    const { error } = await supabase.rpc('sign_sick_note', { p_id: note.id, p_version: version });
    setBusy(false);
    if (error) return setProblem(errorText(error));
    onDone();
  }

  return (
    <>
      <Heading>Doctor</Heading>
      <Chips label="Doctor" options={practitioners.map((p) => ({ value: p.id, label: p.full_name }))} value={v.practitioner} onChange={set('practitioner')} />
      <Heading>Consultation</Heading>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 2 }}><DateField id="ed" label="Date" value={v.examinedDate} onChangeText={set('examinedDate')} /></View>
        <View style={{ flex: 1 }}><TextField id="et" label="Time" placeholder="HH:MM" keyboardType="numbers-and-punctuation" value={v.examinedTime} onChangeText={set('examinedTime')} /></View>
      </View>
      <Chips label="Based on" options={[{ value: 'examination', label: 'I examined the patient' }, { value: 'patient_report', label: "The patient's own account" }]} value={v.basis} onChange={set('basis')} />
      <Heading>Opinion</Heading>
      <Chips label="Fitness" options={[{ value: 'unfit', label: 'Unfit for work' }, { value: 'light_duties', label: 'Light duties only' }]} value={v.fitness} onChange={set('fitness')} />
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}><DateField id="from" label="First day" value={v.from} onChangeText={set('from')} /></View>
        <View style={{ flex: 1 }}><DateField id="to" label="Last day" value={v.to} onChangeText={set('to')} /></View>
      </View>
      <Checkbox label="The patient agreed that the diagnosis may appear on the note" checked={v.disclosed} onChange={set('disclosed')} />
      {v.disclosed ? <TextField id="dx" label="Diagnosis in plain words" value={v.diagnosis} onChangeText={set('diagnosis')} maxLength={300} /> : null}
      <TextField id="emp" label="Employee number (if the patient gave one)" value={v.employer} onChangeText={set('employer')} maxLength={40} />
      <Notice tone="info">
        {esign
          ? 'When you sign, the note is signed electronically and sent to the patient.'
          : `When you issue it, the note is final. Then print it and sign by hand${provider ? `, or sign the PDF with ${provider} and add it here` : ''}. The patient is told to collect it.`}
      </Notice>
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      <Button label="Save draft" variant="secondary" onPress={saveOnly} busy={busy} />
      {isDoctor ? signer.field : null}
      {isDoctor ? <Button label={esign ? 'Sign and issue' : 'Issue'} onPress={sign} busy={busy} /> : <Body muted>The doctor signs and issues the note.</Body>}
      <ConfirmButton label="Throw this draft away" question="The draft is deleted and cannot be brought back." confirmLabel="Throw it away" variant="danger"
        onConfirm={async () => {
          const { error } = await supabase.rpc('discard_draft', { p_kind: 'sick_note', p_id: note.id });
          if (error) setProblem(errorText(error));
          else router.back();
        }} />
    </>
  );
}

export default function IssueSickNote() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isDoctor } = useAuth();
  const { data, loading, error, reload } = useLoad(() => load(id), id);
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const note = data?.note;

  const run = (task: () => Promise<void>) => {
    setProblem(null);
    task().catch((e) => setProblem(errorText(e)));
  };

  async function voidNote() {
    const { error: e } = await supabase.rpc('void_clinical_document', { p_kind: 'sick_note', p_id: id, p_reason: reason.trim() });
    if (e) return setProblem(errorText(e));
    reload();
  }

  return (
    <Screen underHeader>
      <Loaded loading={loading} error={error}>
        {note?.patients ? <Body muted>{`For ${fullName(note.patients)} · ${note.serial}`}</Body> : null}
        {note && data && note.status === 'draft' ? (
          <Draft note={note} practitioners={data.practitioners} esign={data.esign} provider={data.provider} onDone={reload} />
        ) : note?.snapshot ? (
          <>
            <ClinicalDocument snapshot={note.snapshot} signature={note} />
            {problem ? <Notice tone="error">{problem}</Notice> : null}
            {note.status === 'print_to_sign' ? (
              <Button label="Print for signing" onPress={() => run(() => printDocument(sickNoteHtml(note.snapshot!, note)))} />
            ) : null}
            <Button
              label={note.documents ? 'Open the signed PDF' : 'Open as PDF'}
              variant={note.status === 'print_to_sign' ? 'secondary' : 'primary'}
              onPress={() => run(() => (note.documents
                ? openStoredFile(note.documents.storage_path, 'application/pdf', `Sick note ${note.serial}`)
                : openAsPdf(sickNoteHtml(note.snapshot!, note), `Sick note ${note.serial}`)))}
            />
            {note.status === 'print_to_sign' ? (
              <Button label="Send the signed scan to the patient" variant="secondary"
                onPress={() => router.push({ pathname: '/send-document', params: { patient: note.patient_id, category: 'sick_note', title: `Sick note ${note.serial}` } })} />
            ) : null}
            {isDoctor && note.status === 'print_to_sign' && data?.provider ? (
              <AttachSignedPdf
                kind="sick_note" id={note.id} patientId={note.patient_id} title={`Sick note ${note.serial}`} provider={data.provider}
                html={sickNoteHtml(note.snapshot, note, data.provider)} onDone={reload}
              />
            ) : null}
            {isDoctor && note.status !== 'void' ? (
              <>
                <TextField id="reason" label="Reason for cancelling" value={reason} onChangeText={setReason} maxLength={200} />
                <Button label="Cancel this sick note" variant="danger" onPress={voidNote} disabled={!reason.trim()} />
              </>
            ) : null}
          </>
        ) : null}
      </Loaded>
    </Screen>
  );
}
