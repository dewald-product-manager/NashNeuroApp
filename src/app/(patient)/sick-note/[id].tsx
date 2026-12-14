import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';

import { Button } from '@/components/Button';
import { ClinicalDocument } from '@/components/ClinicalDocument';
import { Screen } from '@/components/Screen';
import { Loaded, Notice } from '@/components/ui';
import { openAsPdf, sickNoteHtml, type SickNoteSnapshot } from '@/lib/clinicalDocs';
import { errorText, must, useLoad } from '@/lib/data';
import { supabase } from '@/lib/supabase';

type Row = { snapshot: SickNoteSnapshot; status: string; content_sha256: string | null; void_reason: string | null };

export default function SickNote() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, loading, error } = useLoad(
    async () => (await must(supabase.from('sick_notes').select('snapshot, status, content_sha256, void_reason').eq('id', id).single())) as Row,
    id,
  );
  const [problem, setProblem] = useState<string | null>(null);

  async function pdf() {
    if (!data) return;
    try {
      await openAsPdf(sickNoteHtml(data.snapshot, data), `Sick note ${data.snapshot.serial}`);
    } catch (e) {
      setProblem(errorText(e));
    }
  }

  return (
    <Screen underHeader>
      <Loaded loading={loading} error={error}>
        {data ? (
          <>
            <ClinicalDocument snapshot={data.snapshot} signature={data} />
            {problem ? <Notice tone="error">{problem}</Notice> : null}
            {data.status === 'signed' ? <Button label="Save or share as PDF" onPress={pdf} /> : null}
          </>
        ) : null}
      </Loaded>
    </Screen>
  );
}
