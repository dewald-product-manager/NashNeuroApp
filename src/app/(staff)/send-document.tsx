import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';

import { Button } from '@/components/Button';
import { Checkbox, TextField } from '@/components/inputs';
import { Screen } from '@/components/Screen';
import { Body, Chips, Notice, Row } from '@/components/ui';
import { errorText } from '@/lib/data';
import { CATEGORY_LABELS, pickFiles, uploadDocument, type DocumentCategory, type PickedFile } from '@/lib/files';
import { useAuth } from '@/providers/AuthProvider';

const CATEGORIES: DocumentCategory[] = ['report', 'letter', 'result', 'imaging', 'referral', 'sick_note', 'prescription', 'invoice', 'education', 'other'];

export default function SendDocument() {
  const params = useLocalSearchParams<{ patient: string; category?: string; title?: string }>();
  const { session } = useAuth();
  const [category, setCategory] = useState<DocumentCategory | null>((params.category as DocumentCategory) ?? null);
  const [title, setTitle] = useState(params.title ?? '');
  const [hold, setHold] = useState(false);
  const [file, setFile] = useState<PickedFile | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function choose() {
    const picked = await pickFiles(false);
    if (picked.problem) setProblem(picked.problem);
    if (picked.files[0]) setFile(picked.files[0]);
  }

  async function send() {
    if (!category || !file || !title.trim()) return setProblem('Choose a kind of document, a file and a title.');
    setBusy(true);
    setProblem(null);
    try {
      await uploadDocument({ file, by: 'practice', userId: session!.user.id, patientId: params.patient, category, title: title.trim(), clinicianHold: hold });
      router.back();
    } catch (e) {
      setProblem(errorText(e));
      setBusy(false);
    }
  }

  return (
    <Screen underHeader>
      <Chips label="Kind of document" options={CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABELS[c] }))} value={category} onChange={setCategory} />
      <TextField id="title" label="Title the patient sees" value={title} onChangeText={setTitle} maxLength={200} required />
      {file ? <Row icon="document-outline" title={file.name} subtitle={`${Math.ceil(file.size / 1024)} KB`} /> : null}
      <Button label={file ? 'Choose a different file' : 'Choose a file'} variant="secondary" onPress={choose} />
      <Checkbox label="Hold until the doctor has discussed it with the patient" checked={hold} onChange={setHold} />
      <Body muted>A held document is filed but stays hidden from the patient until someone unticks the hold.</Body>
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      <Button label="Send to the patient" onPress={send} busy={busy} disabled={!file} />
    </Screen>
  );
}
