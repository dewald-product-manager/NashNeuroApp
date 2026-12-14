import { useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { Body, Card, Empty, Loaded, Notice, Row } from '@/components/ui';
import { errorText, must, useLoad } from '@/lib/data';
import { CATEGORY_LABELS, openStoredFile, type DocumentCategory } from '@/lib/files';
import { formatDateTime } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import { spacing } from '@/theme';

type Doc = {
  id: string; title: string; category: DocumentCategory; storage_path: string; mime_type: string; size_bytes: number; created_at: string;
  patients: { first_names: string | null; surname: string } | null;
};

const load = async () =>
  (await must(
    supabase
      .from('documents')
      .select('id, title, category, storage_path, mime_type, size_bytes, created_at, patients(first_names, surname)')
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
  const [problem, setProblem] = useState<string | null>(null);

  async function decide(doc: Doc, status: 'available' | 'rejected') {
    const { error: e } = await supabase
      .from('documents')
      .update({ status, released_by: session?.user.id, released_at: new Date().toISOString() })
      .eq('id', doc.id);
    if (e) setProblem(errorText(e));
    reload();
  }

  return (
    <Screen underHeader onRefresh={reload}>
      <Body muted>Open each file before accepting it. Reject anything that is not what it says, or that will not open.</Body>
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      <Loaded loading={loading} error={error}>
        {data?.length === 0 ? <Empty>Nothing to check.</Empty> : null}
        {data?.map((d) => (
          <Card key={d.id}>
            <Row
              icon="document-outline"
              title={d.title}
              subtitle={`${d.patients ? [d.patients.first_names, d.patients.surname].filter(Boolean).join(' ') : 'Account not linked yet'} · ${CATEGORY_LABELS[d.category]} · ${formatDateTime(d.created_at)}`}
              onPress={() => openStoredFile(d.storage_path, d.mime_type, d.title).catch((e) => setProblem(errorText(e)))}
            />
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Button label="Accept" compact onPress={() => decide(d, 'available')} />
              <Button label="Reject" variant="secondary" compact onPress={() => decide(d, 'rejected')} />
            </View>
          </Card>
        ))}
      </Loaded>
    </Screen>
  );
}
