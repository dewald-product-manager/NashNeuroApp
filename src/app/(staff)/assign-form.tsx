import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';

import { Button } from '@/components/Button';
import { DateField, TextField } from '@/components/inputs';
import { Screen } from '@/components/Screen';
import { Chips, Loaded, Notice } from '@/components/ui';
import { latestTemplates } from '@/forms/engine';
import { errorText, must, useLoad } from '@/lib/data';
import { typedToIso } from '@/lib/format';
import { supabase } from '@/lib/supabase';

type Template = { slug: string; version: number; title: string };

export default function AssignForm() {
  const { patient } = useLocalSearchParams<{ patient: string }>();
  const { data, loading, error } = useLoad(async () =>
    latestTemplates((await must(supabase.from('form_templates').select('slug, version, title').eq('active', true))) as Template[]),
  );
  const [slug, setSlug] = useState<string | null>(null);
  const [due, setDue] = useState('');
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send() {
    setProblem(null);
    if (!slug) return setProblem('Choose a form.');
    const dueIso = due.trim() ? typedToIso(due) : null;
    if (due.trim() && !dueIso) return setProblem('Write the date as DD / MM / YYYY.');
    setBusy(true);
    const failed = await must(supabase.from('form_assignments').insert({
      patient_id: patient, template_slug: slug, note: note.trim() || null,
      due_at: dueIso ? new Date(`${dueIso}T17:00:00+02:00`).toISOString() : null,
    })).then(() => null, errorText);
    setBusy(false);
    if (failed) return setProblem(failed);
    router.back();
  }

  return (
    <Screen underHeader>
      <Loaded loading={loading} error={error}>
        <Chips label="Form" options={(data ?? []).map((t) => ({ value: t.slug, label: t.title }))} value={slug} onChange={setSlug} />
        <DateField id="due" label="Please send by (optional)" value={due} onChangeText={setDue} />
        <TextField id="note" label="Note to the patient (optional)" value={note} onChangeText={setNote} maxLength={500} multiline />
        {problem ? <Notice tone="error">{problem}</Notice> : null}
        <Button label="Ask the patient" onPress={send} busy={busy} />
      </Loaded>
    </Screen>
  );
}
