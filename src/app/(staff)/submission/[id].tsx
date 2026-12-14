import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { Body, Card, Heading, Loaded, Notice, Row } from '@/components/ui';
import { isVisible } from '@/forms/engine';
import { optionLabel, optionValue, type Answers, type Field, type FormSchema } from '@/forms/types';
import { errorText, must, useLoad } from '@/lib/data';
import { openStoredFile } from '@/lib/files';
import { formatDateTime, typedToIso } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import { colors, spacing } from '@/theme';

type Submission = {
  id: string; reference: string; patient_id: string | null; answers: Answers; signed_name: string | null; signed_at: string | null;
  signature_method: string | null; content_sha256: string | null; score: number | null; status: string; created_at: string;
  form_templates: { title: string; slug: string; version: number; schema: FormSchema } | null;
};
type Doc = { id: string; title: string; storage_path: string; mime_type: string; status: string };

// Patient-file columns a form answer may update, by the field's prefill key.
const FILE_COLUMNS = new Set([
  'surname', 'first_names', 'id_number', 'date_of_birth', 'mobile', 'email', 'medical_aid_scheme', 'medical_aid_number',
  'medical_aid_plan', 'dependant_code', 'main_member', 'next_of_kin_name', 'next_of_kin_relationship', 'next_of_kin_phone', 'referring_doctor',
]);

async function loadSubmission(id: string) {
  const sub = (await must(
    supabase
      .from('form_submissions')
      .select('id, reference, patient_id, answers, signed_name, signed_at, signature_method, content_sha256, score, status, created_at, form_templates(title, slug, version, schema)')
      .eq('id', id)
      .single(),
  )) as unknown as Submission;
  const docIds = Object.values(sub.answers).flatMap((v) => (Array.isArray(v) ? v : []));
  const docs = docIds.length
    ? ((await must(supabase.from('documents').select('id, title, storage_path, mime_type, status').in('id', docIds))) as Doc[])
    : [];
  if (sub.patient_id) void supabase.rpc('log_patient_view', { p_patient: sub.patient_id, p_what: 'form' });
  return { sub, docs };
}

function answerText(field: Field, value: Answers[string] | undefined): string {
  if (value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if ((field.type === 'radio' || field.type === 'select') && typeof value === 'string') {
    const option = field.options.find((o) => optionValue(o) === value);
    return option ? optionLabel(option) : value;
  }
  if (Array.isArray(value)) return `${value.length} file(s), listed below`;
  return String(value);
}

export default function SubmissionView() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const { data, loading, error, reload } = useLoad(() => loadSubmission(id), id);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function setStatus(status: 'reviewed' | 'filed') {
    const change = status === 'reviewed'
      ? { status, reviewed_by: session?.user.id, reviewed_at: new Date().toISOString() }
      : { status, filed_at: new Date().toISOString() };
    const { error: e } = await supabase.from('form_submissions').update(change).eq('id', id);
    if (e) return setProblem(errorText(e));
    reload();
  }

  async function updateFile() {
    if (!data?.sub.patient_id || !data.sub.form_templates) return;
    const changes: Record<string, string> = {};
    for (const field of data.sub.form_templates.schema.sections.flatMap((s) => s.fields)) {
      if (!('prefill' in field) || !field.prefill || !FILE_COLUMNS.has(field.prefill)) continue;
      const value = data.sub.answers[field.id];
      if (typeof value !== 'string' || !value.trim()) continue;
      const v = field.prefill === 'date_of_birth' ? typedToIso(value) : value.trim();
      if (v) changes[field.prefill] = v;
    }
    if (Object.keys(changes).length === 0) return setNotice('This form has no details to copy.');
    const { error: e } = await supabase.from('patients').update(changes).eq('id', data.sub.patient_id);
    if (e) return setProblem(errorText(e));
    setNotice(`Copied ${Object.keys(changes).length} detail(s) into the patient file.`);
  }

  const sub = data?.sub;
  const schema = sub?.form_templates?.schema;
  return (
    <Screen underHeader>
      <Stack.Screen options={{ title: sub?.form_templates?.title ?? 'Form' }} />
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      {notice ? <Notice tone="success">{notice}</Notice> : null}
      <Loaded loading={loading} error={error}>
        {sub && schema ? (
          <>
            <Card>
              <Body>{`Reference ${sub.reference} · sent ${formatDateTime(sub.created_at)}`}</Body>
              {sub.signed_name ? (
                <Body muted>{`Signed "${sub.signed_name}" at ${formatDateTime(sub.signed_at!)} (typed name, confirmed with the phone's lock)`}</Body>
              ) : null}
              {sub.score !== null ? <Body>{`Score ${sub.score}`}</Body> : null}
              <Text style={styles.hash} selectable>{`SHA-256 ${sub.content_sha256}`}</Text>
              {!sub.patient_id ? <Notice tone="warning">Not linked to a patient file yet. Link the account under Accounts to link.</Notice> : null}
            </Card>
            {schema.sections.map((section) => {
              const fields = section.fields.filter((f) => f.type !== 'terms' && f.type !== 'note' && f.type !== 'signature' && isVisible(f, sub.answers));
              if (fields.length === 0) return null;
              return (
                <Card key={section.id}>
                  <Heading>{section.title}</Heading>
                  {fields.map((f) => (
                    <View key={f.id} style={styles.pair}>
                      <Text style={styles.q}>{'label' in f && f.label ? f.label : 'text' in f ? f.text : f.id}</Text>
                      <Text style={styles.a} selectable>{answerText(f, sub.answers[f.id])}</Text>
                    </View>
                  ))}
                </Card>
              );
            })}
            {data.docs.length ? <Heading>Attached files</Heading> : null}
            {data.docs.map((d) => (
              <Row key={d.id} icon="document-outline" title={d.title} badge={d.status === 'quarantine' ? { text: 'To check', tone: 'attention' } : undefined}
                onPress={() => openStoredFile(d.storage_path, d.mime_type, d.title).catch((e) => setProblem(errorText(e)))} />
            ))}
            {sub.patient_id ? (
              <>
                <Button label="Copy details into the patient file" variant="secondary" onPress={updateFile} />
                <Button label="Open the patient file" variant="secondary" onPress={() => router.push({ pathname: '/patient/[id]', params: { id: sub.patient_id! } })} />
              </>
            ) : null}
            {sub.status === 'submitted' ? <Button label="Mark as reviewed" onPress={() => setStatus('reviewed')} /> : null}
            {sub.status !== 'filed' ? <Button label="Mark as filed in GoodX" variant="secondary" onPress={() => setStatus('filed')} /> : null}
          </>
        ) : null}
      </Loaded>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pair: { gap: 2, paddingVertical: spacing.xs, borderBottomWidth: 1, borderBottomColor: colors.surface2 },
  q: { fontSize: 14, color: colors.slate },
  a: { fontSize: 16, color: colors.text },
  hash: { fontSize: 11, color: colors.slate },
});
