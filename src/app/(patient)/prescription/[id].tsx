import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';

import { Button } from '@/components/Button';
import { ClinicalDocument } from '@/components/ClinicalDocument';
import { Screen } from '@/components/Screen';
import { Loaded, Notice } from '@/components/ui';
import { openAsPdf, SIGNATURE_COLUMNS, prescriptionHtml, type Signature, type PrescriptionSnapshot } from '@/lib/clinicalDocs';
import { errorText, must, useLoad } from '@/lib/data';
import { openStoredFile } from '@/lib/files';
import { supabase } from '@/lib/supabase';

type Row = Signature & { snapshot: PrescriptionSnapshot; documents: { storage_path: string } | null };

export default function Prescription() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, loading, error } = useLoad(
    async () => (await must(supabase.from('prescriptions').select(`snapshot, ${SIGNATURE_COLUMNS}, documents(storage_path)`).eq('id', id).single())) as unknown as Row,
    id,
  );
  const [problem, setProblem] = useState<string | null>(null);

  async function pdf() {
    if (!data) return;
    try {
      // With an advanced electronic signature, the PDF the doctor signed is the document itself.
      if (data.documents) await openStoredFile(data.documents.storage_path, 'application/pdf', data.snapshot.serial);
      else await openAsPdf(prescriptionHtml(data.snapshot, data), `Prescription ${data.snapshot.serial}`);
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
            {data.status === 'signed' ? <Button label={data.documents ? 'Open the signed PDF' : 'Save or share as PDF'} onPress={pdf} /> : null}
          </>
        ) : null}
      </Loaded>
    </Screen>
  );
}
