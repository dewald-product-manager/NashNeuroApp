import { useRef, useState } from 'react';
import { router } from 'expo-router';

import { Button } from '@/components/Button';
import { TextField } from '@/components/inputs';
import { Screen } from '@/components/Screen';
import { Body, Chips, Heading, Loaded, Notice, Row } from '@/components/ui';
import { errorText, useLoad } from '@/lib/data';
import { CATEGORY_LABELS, photosApart, pickFiles, pickPhotos, uploadDocument, type DocumentCategory, type PickedFile } from '@/lib/files';
import { loadMyFile } from '@/lib/patient';
import { useAuth } from '@/providers/AuthProvider';

const PATIENT_CATEGORIES: DocumentCategory[] = ['imaging', 'report', 'referral', 'result', 'id_document', 'medical_aid_card', 'other'];

export default function Upload() {
  const { session } = useAuth();
  const userId = session?.user.id ?? '';
  const { data, loading, error } = useLoad(() => loadMyFile(userId), userId);
  const [category, setCategory] = useState<DocumentCategory | null>(null);
  const [title, setTitle] = useState('');
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  // Files that arrived before a later one failed: trying again must not send them twice.
  const sent = useRef(new Map<string, string>());

  async function choose(pick: typeof pickPhotos) {
    setProblem(null);
    const picked = await pick();
    if (picked.problem) setProblem(picked.problem);
    setFiles((prev) => [...prev, ...picked.files].slice(0, 8));
  }

  async function send() {
    if (!category) return setProblem('Choose what kind of document this is.');
    if (files.length === 0) return setProblem('Choose at least one file.');
    setBusy(true);
    setProblem(null);
    try {
      for (const [i, file] of files.entries()) {
        if (sent.current.has(file.uri)) continue;
        const name = title.trim() ? (files.length > 1 ? `${title.trim()} (${i + 1})` : title.trim()) : file.name;
        sent.current.set(
          file.uri,
          await uploadDocument({ file, by: 'patient', userId, patientId: data?.file?.id ?? null, category, title: name }),
        );
      }
      setDone(true);
    } catch (e) {
      setProblem(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <Screen underHeader>
        <Notice tone="success">Sent. The practice will check it and add it to your file.</Notice>
        <Button label="Done" onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen underHeader>
      <Loaded loading={loading} error={error}>
        <Body>
          Send scans, reports, referral letters or a photo of your medical aid card. Only the practice can see them.
          PDFs and photos, up to 20 MB each.
        </Body>
        <Heading>What is it?</Heading>
        <Chips
          label="Kind of document"
          options={PATIENT_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABELS[c] }))}
          value={category}
          onChange={setCategory}
        />
        <TextField id="title" label="A short name (optional)" value={title} onChangeText={setTitle} placeholder="MRI lumbar spine, March" maxLength={120} />
        <Heading>Files</Heading>
        {files.map((f, i) => (
          <Row key={`${f.uri}-${i}`} icon="document-outline" title={f.name} subtitle={`${Math.ceil(f.size / 1024)} KB`} />
        ))}
        <Button label={files.length ? 'Add another file' : 'Choose files'} variant="secondary" onPress={() => choose(pickFiles)} />
        {photosApart ? <Button label="Choose photos" variant="secondary" onPress={() => choose(pickPhotos)} /> : null}
        {problem ? <Notice tone="error">{problem}</Notice> : null}
        <Button label="Send to the practice" onPress={send} busy={busy} disabled={files.length === 0} />
      </Loaded>
    </Screen>
  );
}
