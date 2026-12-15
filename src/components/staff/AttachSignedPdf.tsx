import { useState } from 'react';

import { Button } from '@/components/Button';
import { useSigner } from '@/components/staff/useSigner';
import { Body, Card, Heading, Notice, Row } from '@/components/ui';
import { openAsPdf } from '@/lib/clinicalDocs';
import { errorText } from '@/lib/data';
import { pickFiles, type PickedFile } from '@/lib/files';
import { attachSignedPdf } from '@/lib/signing';
import { useAuth } from '@/providers/AuthProvider';

type Props = {
  kind: 'sick_note' | 'prescription';
  id: string;
  patientId: string;
  /** Title of the file, e.g. "Sick note SN-…". */
  title: string;
  provider: string;
  /** The PDF to sign, worded for an advanced electronic signature. */
  html: string;
  onDone: () => void;
};

/** Signing with the practice's accredited provider: take the PDF there, bring the signed one back. */
export function AttachSignedPdf({ kind, id, patientId, title, provider, html, onDone }: Props) {
  const { session } = useAuth();
  const signer = useSigner();
  const [file, setFile] = useState<PickedFile | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function choose() {
    setProblem(null);
    const picked = await pickFiles(false);
    if (picked.problem) return setProblem(picked.problem);
    const chosen = picked.files[0];
    if (!chosen) return;
    if (chosen.mimeType !== 'application/pdf') return setProblem('Choose the signed PDF, not a photo.');
    setFile(chosen);
  }

  async function attach() {
    if (!file) return;
    setBusy(true);
    setProblem(await signer.confirm('Confirm it is you to add the signed document').then(async (wrong) => {
      if (wrong) return wrong;
      try {
        await attachSignedPdf({ kind, id, patientId, userId: session!.user.id, title, file });
        onDone();
        return null;
      } catch (e) {
        return errorText(e);
      }
    }));
    setBusy(false);
  }

  return (
    <Card>
      <Heading>{`Or sign it with ${provider}`}</Heading>
      <Body>{`1. Open the PDF below and save it. Sign it in ${provider} with your own advanced electronic signature.`}</Body>
      <Button label="Open the PDF to sign" variant="secondary" onPress={() => openAsPdf(html, title).catch((e) => setProblem(errorText(e)))} />
      <Body>2. Save the signed PDF on this device and choose it here. The patient then gets it in the app.</Body>
      {file ? <Row icon="document-lock-outline" title={file.name} subtitle={`${Math.ceil(file.size / 1024)} KB`} /> : null}
      <Button label={file ? 'Choose a different PDF' : 'Choose the signed PDF'} variant="secondary" onPress={choose} disabled={busy} />
      {file ? signer.field : null}
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      {file ? <Button label="Add the signed PDF and send it to the patient" onPress={attach} busy={busy} /> : null}
    </Card>
  );
}
