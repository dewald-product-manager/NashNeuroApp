import { useState } from 'react';

import { Button } from '@/components/Button';
import { ConfirmButton } from '@/components/ConfirmButton';
import { Screen } from '@/components/Screen';
import { Body, Card, Empty, Loaded, Notice, Row } from '@/components/ui';
import { errorText, must, useLoad } from '@/lib/data';
import { CATEGORY_LABELS, openStoredFile, type DocumentCategory } from '@/lib/files';
import { formatDateTime } from '@/lib/format';
import { backend } from '@/lib/backend';
import { useAuth } from '@/providers/AuthProvider';

type Doc = {
  id: string; patient_id: string | null; title: string; category: DocumentCategory; storage_path: string; mime_type: string; size_bytes: number; created_at: string;
  patients: { first_names: string | null; surname: string } | null;
};

const nameOf = (d: Doc) => (d.patients ? [d.patients.first_names, d.patients.surname].filter(Boolean).join(' ') : 'Account not linked yet');

const load = async () =>
  (await must(
    backend
      .from('documents')
      .select('id, patient_id, title, category, storage_path, mime_type, size_bytes, created_at, patients(first_names, surname)')
      .eq('status', 'quarantine')
      .order('created_at'),
  )) as unknown as Doc[];

/**
 * Patients' uploads wait here until someone at the practice has looked at
 * them. Opening a file here is the check: anything unexpected is rejected.
 */
export default function Uploads() {
  const { session } = useAuth();
  const { data, loading, error, reload } = useLoad(load);
  const [problem, setProblem] = useState<{ id: string; text: string } | null>(null);

  async function decide(doc: Doc, status: 'available' | 'rejected') {
    setProblem(null);
    const { data: rows, error: e } = await backend
      .from('documents')
      .update({ status, released_by: session?.user.id, released_at: new Date().toISOString() })
      .eq('id', doc.id)
      .eq('status', 'quarantine')
      .select('id');
    if (e) return setProblem({ id: doc.id, text: errorText(e) });
    if (!rows.length) setProblem({ id: doc.id, text: 'This has changed. A colleague may have checked it already.' });
    reload();
  }

  async function open(doc: Doc) {
    setProblem(null);
    try {
      await openStoredFile(doc.storage_path, doc.mime_type, doc.title, async () => {
        // Not noted in the patient's access log: not opened.
        if (doc.patient_id) await must(backend.rpc('log_patient_view', { p_patient: doc.patient_id, p_what: 'document' }));
      });
    } catch (e) {
      setProblem({ id: doc.id, text: errorText(e) });
    }
  }

  return (
    <Screen underHeader onRefresh={reload}>
      <Body muted>Open each file before accepting it. Reject anything that is not what it says, or that will not open.</Body>
      <Loaded loading={loading} error={error}>
        {data?.length === 0 ? <Empty>Nothing to check.</Empty> : null}
        {data?.map((d) => (
          <Card key={d.id}>
            <Row
              icon="document-outline"
              title={d.title}
              subtitle={`${nameOf(d)} · ${CATEGORY_LABELS[d.category]} · ${formatDateTime(d.created_at)}`}
              onPress={() => open(d)}
            />
            {problem?.id === d.id ? <Notice tone="error">{problem.text}</Notice> : null}
            <Button label="Accept" onPress={() => decide(d, 'available')} />
            <ConfirmButton
              label="Reject"
              question={`Reject "${d.title}" from ${d.patients ? nameOf(d) : 'an account that is not linked yet'}?`}
              confirmLabel="Yes, reject it"
              onConfirm={() => decide(d, 'rejected')}
            />
          </Card>
        ))}
      </Loaded>
    </Screen>
  );
}
