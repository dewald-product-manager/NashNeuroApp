import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';

import { Button } from '@/components/Button';
import { ConfirmButton } from '@/components/ConfirmButton';
import { Checkbox, TextField } from '@/components/inputs';
import { Screen } from '@/components/Screen';
import { Body, Chips, Heading, Loaded, Notice, Row } from '@/components/ui';
import { errorText, must, useLoad } from '@/lib/data';
import { CATEGORY_LABELS, pickFiles, uploadDocument, type DocumentCategory, type PickedFile } from '@/lib/files';
import { fullName, type PatientFile } from '@/lib/patient';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';

const CATEGORIES: DocumentCategory[] = ['report', 'letter', 'result', 'imaging', 'referral', 'sick_note', 'prescription', 'invoice', 'education', 'other'];

export default function SendDocument() {
  const params = useLocalSearchParams<{ patient: string; category?: string; title?: string }>();
  const { session } = useAuth();
  const { data: patient, loading, error } = useLoad(
    async () => (await must(supabase.from('patients').select('title, first_names, surname, user_id').eq('id', params.patient).single())) as PatientFile,
    params.patient,
  );
  const [category, setCategory] = useState<DocumentCategory | null>((params.category as DocumentCategory) ?? null);
  const [title, setTitle] = useState(params.title ?? '');
  const [hold, setHold] = useState(false);
  const [file, setFile] = useState<PickedFile | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const ready = category && file && title.trim();

  async function choose() {
    setProblem(null);
    try {
      const picked = await pickFiles(false);
      if (picked.problem) setProblem(picked.problem);
      if (picked.files[0]) setFile(picked.files[0]);
    } catch (e) {
      setProblem(errorText(e));
    }
  }

  async function send() {
    if (!category || !file || !title.trim()) return;
    setProblem(null);
    try {
      await uploadDocument({ file, by: 'practice', userId: session!.user.id, patientId: params.patient, category, title: title.trim(), clinicianHold: hold });
      router.back();
    } catch (e) {
      setProblem(errorText(e));
    }
  }

  const name = patient ? fullName(patient) : '';
  return (
    <Screen underHeader>
      <Loaded loading={loading} error={error}>
        <Heading>{`For ${name}`}</Heading>
        {patient && !patient.user_id ? <Notice tone="warning">This patient does not use the app yet. They will only see the document once their account is linked.</Notice> : null}
      </Loaded>
      <Chips label="Kind of document" options={CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABELS[c] }))} value={category} onChange={setCategory} />
      <TextField id="title" label="Title the patient sees" value={title} onChangeText={setTitle} maxLength={200} required />
      {file ? <Row icon="document-outline" title={file.name} subtitle={`${Math.ceil(file.size / 1024)} KB`} /> : null}
      <Button label={file ? 'Choose a different file' : 'Choose a file'} variant="secondary" onPress={choose} />
      <Checkbox label="Hold until the doctor has discussed it with the patient" checked={hold} onChange={setHold} />
      <Body muted>A held document is filed but stays hidden from the patient until someone opens it in the patient file and releases it.</Body>
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      {!ready ? <Body muted>Choose the kind of document, a title and a file first.</Body> : null}
      <ConfirmButton
        label={hold ? 'File it on hold' : 'Send to the patient'}
        variant="primary"
        disabled={!ready || !patient}
        confirmDisabled={!ready || !patient}
        question={hold ? `File "${title.trim()}" for ${name}? It stays hidden until it is released.` : `Send "${title.trim()}" to ${name}? They can open it in the app straight away.`}
        confirmLabel={hold ? 'Yes, file it' : 'Yes, send it'}
        onConfirm={send}
      />
    </Screen>
  );
}
