import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';

import { Button } from '@/components/Button';
import { ConfirmButton } from '@/components/ConfirmButton';
import { TextField } from '@/components/inputs';
import { Screen } from '@/components/Screen';
import { Body, Card, Heading, Loaded, Notice, Row } from '@/components/ui';
import { errorText, must, useLoad } from '@/lib/data';
import { CATEGORY_LABELS, openStoredFile, type DocumentCategory } from '@/lib/files';
import { formatDateTime } from '@/lib/format';
import { fullName, type PatientFile } from '@/lib/patient';
import { backend } from '@/lib/backend';
import { useAuth } from '@/providers/AuthProvider';

type Doc = {
  id: string; patient_id: string | null; title: string; category: DocumentCategory; direction: 'to_patient' | 'from_patient';
  status: 'quarantine' | 'available' | 'rejected'; clinician_hold: boolean; storage_path: string; mime_type: string; created_at: string;
  voided_at: string | null; void_reason: string | null;
  patients: Pick<PatientFile, 'title' | 'first_names' | 'surname'> | null;
};

async function load(id: string) {
  const [doc, notes, scripts] = await Promise.all([
    must(
      backend
        .from('documents')
        .select('id, patient_id, title, category, direction, status, clinician_hold, storage_path, mime_type, created_at, voided_at, void_reason, patients(title, first_names, surname)')
        .eq('id', id)
        .single(),
    ),
    must(backend.from('sick_notes').select('id, serial').eq('signed_document_id', id)),
    must(backend.from('prescriptions').select('id, serial').eq('signed_document_id', id)),
  ]);
  const note = (notes as { id: string; serial: string }[])[0];
  const script = (scripts as { id: string; serial: string }[])[0];
  return {
    doc: doc as unknown as Doc,
    signed: note
      ? { ...note, what: 'sick note', pathname: '/issue-sick-note/[id]' as const }
      : script ? { ...script, what: 'prescription', pathname: '/issue-prescription/[id]' as const } : null,
  };
}

function state(d: Doc): { text: string; tone: 'good' | 'attention' | 'bad' } {
  if (d.voided_at) return { text: 'Withdrawn', tone: 'bad' };
  if (d.status === 'quarantine') return { text: 'To check', tone: 'attention' };
  if (d.status === 'rejected') return { text: 'Rejected', tone: 'bad' };
  if (d.clinician_hold) return { text: 'Held', tone: 'attention' };
  return { text: d.direction === 'to_patient' ? 'Released' : 'Accepted', tone: 'good' };
}

export default function DocumentDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const { data, loading, error, reload } = useLoad(() => load(id), id);
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const doc = data?.doc;
  const signed = data?.signed;
  const name = doc?.patients ? fullName(doc.patients) : 'the patient';
  const live = doc && !doc.voided_at;

  async function open() {
    if (!doc) return;
    setProblem(null);
    try {
      await openStoredFile(doc.storage_path, doc.mime_type, doc.title, async () => {
        // Not noted in the patient's access log: not opened.
        if (doc.patient_id) await must(backend.rpc('log_patient_view', { p_patient: doc.patient_id, p_what: 'document' }));
      });
    } catch (e) {
      setProblem(errorText(e));
    }
  }

  async function change(values: Record<string, unknown>) {
    if (!doc) return;
    setProblem(null);
    // Only from the state on this screen: a colleague may have decided something else meanwhile.
    const { data: rows, error: e } = await backend
      .from('documents')
      .update(values)
      .eq('id', id)
      .eq('status', doc.status)
      .eq('clinician_hold', doc.clinician_hold)
      .isNull('voided_at')
      .select('id');
    if (e) return setProblem(errorText(e));
    if (!rows.length) setProblem('This has changed. Check the document again.');
    reload();
  }

  const release = (values: Record<string, unknown>) => change({ ...values, released_by: session?.user.id, released_at: new Date().toISOString() });

  return (
    <Screen underHeader onRefresh={reload}>
      <Loaded loading={loading} error={error}>
        {doc ? (
          <>
            <Card>
              <Heading>{doc.title}</Heading>
              <Row
                title={CATEGORY_LABELS[doc.category]}
                subtitle={`${doc.direction === 'from_patient' ? 'From' : 'To'} ${doc.patients ? name : 'an account that is not linked yet'} · ${formatDateTime(doc.created_at)}`}
                badge={state(doc)}
              />
              {doc.voided_at ? <Body>{`Withdrawn ${formatDateTime(doc.voided_at)}. Reason: ${doc.void_reason ?? 'not given'}`}</Body> : null}
            </Card>
            {problem ? <Notice tone="error">{problem}</Notice> : null}
            <Button label="Open" onPress={open} />
            {doc.patient_id ? (
              <Button label="Go to the patient file" variant="secondary" onPress={() => router.navigate({ pathname: '/patient/[id]', params: { id: doc.patient_id! } })} />
            ) : null}

            {live && doc.direction === 'from_patient' && doc.status === 'quarantine' ? (
              <>
                <Body muted>Open the file before accepting it. Reject anything that is not what it says, or that will not open.</Body>
                <Button label="Accept" variant="secondary" onPress={() => release({ status: 'available' })} />
                <ConfirmButton label="Reject" variant="danger" question={`Reject "${doc.title}" from ${name}?`} confirmLabel="Yes, reject it" onConfirm={() => release({ status: 'rejected' })} />
              </>
            ) : null}
            {live && doc.status === 'rejected' ? (
              <ConfirmButton label="Accept after all" question={`Accept "${doc.title}" into the file of ${name}?`} confirmLabel="Yes, accept it" onConfirm={() => release({ status: 'available' })} />
            ) : null}

            {live && doc.direction === 'to_patient' && doc.status === 'available' ? (
              doc.clinician_hold ? (
                <>
                  <Body muted>The patient cannot see this document yet.</Body>
                  <ConfirmButton label="Release to the patient" question={`Show "${doc.title}" to ${name}? They can open it in the app straight away.`} confirmLabel="Yes, release it"
                    onConfirm={() => release({ clinician_hold: false })} />
                </>
              ) : signed ? (
                <>
                  <Notice tone="info">{`This is the signed PDF of ${signed.what} ${signed.serial}. To take it back, the doctor cancels the ${signed.what} itself.`}</Notice>
                  <Button label={`Open the ${signed.what}`} variant="secondary" onPress={() => router.push({ pathname: signed.pathname, params: { id: signed.id } })} />
                </>
              ) : (
                <ConfirmButton label="Withdraw" variant="danger" confirmLabel="Yes, withdraw it" confirmDisabled={!reason.trim()}
                  question={`Withdraw "${doc.title}"? ${name} will no longer see it in the app, but may have kept a copy.`}
                  onConfirm={() => change({ voided_at: new Date().toISOString(), void_reason: reason.trim() })}>
                  <TextField id="reason" label="Reason" value={reason} onChangeText={setReason} maxLength={200} required />
                </ConfirmButton>
              )
            ) : null}
          </>
        ) : null}
      </Loaded>
    </Screen>
  );
}
