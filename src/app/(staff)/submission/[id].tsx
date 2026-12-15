import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';

import { Button } from '@/components/Button';
import { ConfirmButton } from '@/components/ConfirmButton';
import { Screen } from '@/components/Screen';
import { FileForForm } from '@/components/staff/FileForForm';
import { Body, Card, Heading, Loaded, Notice, Row } from '@/components/ui';
import { isVisible } from '@/forms/engine';
import { tidyField } from '@/forms/field-rules';
import { optionLabel, optionValue, type Answers, type Field, type FormSchema } from '@/forms/types';
import { errorText, must, useLoad } from '@/lib/data';
import { openStoredFile } from '@/lib/files';
import { formatDateOnly, formatDateTime, typedToIso } from '@/lib/format';
import { fullName, type PatientFile } from '@/lib/patient';
import { backend } from '@/lib/backend';
import { useAuth } from '@/providers/AuthProvider';
import { colors, spacing } from '@/theme';

type Submission = {
  id: string; reference: string; patient_id: string | null; answers: Answers; signed_name: string | null; signed_at: string | null;
  signature_method: string | null; content_sha256: string | null; score: number | null; status: string; created_at: string;
  given_first_names: string | null; given_surname: string | null; given_birth_date: string | null;
  forms_devices: { name: string } | null;
  form_templates: { title: string; slug: string; version: number; schema: FormSchema } | null;
};
const SIGNED_HOW: Record<string, string> = {
  typed_name_device_auth: "typed name, confirmed with the phone's lock",
  typed_name_at_practice: "typed name, on the practice's iPad",
};
type Doc = { id: string; title: string; storage_path: string; mime_type: string; status: string };

// Patient-file columns a form answer may update, by the field's prefill key.
const FILE_COLUMNS = new Set([
  'surname', 'first_names', 'id_number', 'date_of_birth', 'mobile', 'email', 'medical_aid_scheme', 'medical_aid_number',
  'medical_aid_plan', 'dependant_code', 'main_member', 'next_of_kin_name', 'next_of_kin_relationship', 'next_of_kin_phone', 'referring_doctor',
]);

async function loadSubmission(id: string) {
  const sub = (await must(
    backend
      .from('form_submissions')
      .select('id, reference, patient_id, answers, signed_name, signed_at, signature_method, content_sha256, score, status, created_at, given_first_names, given_surname, given_birth_date, forms_devices(name), form_templates(title, slug, version, schema)')
      .eq('id', id)
      .single(),
  )) as unknown as Submission;
  const docIds = Object.values(sub.answers).flatMap((v) => (Array.isArray(v) ? v : []));
  const docs = docIds.length
    ? ((await must(backend.from('documents').select('id, title, storage_path, mime_type, status').in('id', docIds))) as Doc[])
    : [];
  const file = sub.patient_id ? ((await must(backend.from('patients').select('*').eq('id', sub.patient_id).single())) as PatientFile) : null;
  if (sub.patient_id) void backend.rpc('log_patient_view', { p_patient: sub.patient_id, p_what: 'form' });
  return { sub, docs, file };
}

/** What the form says about the patient, by the column of the patient file it belongs in. */
function fileDetails(sub: Submission): { column: string; label: string; value: string }[] {
  const found = new Map<string, { column: string; label: string; value: string }>();
  for (const field of sub.form_templates?.schema.sections.flatMap((s) => s.fields) ?? []) {
    if (!('prefill' in field) || !field.prefill || !FILE_COLUMNS.has(field.prefill)) continue;
    const typed = sub.answers[field.id];
    if (typeof typed !== 'string' || !typed.trim()) continue;
    const value = field.prefill === 'date_of_birth' ? typedToIso(typed) : field.rule ? tidyField(field.rule, typed) : typed.trim();
    if (value) found.set(field.prefill, { column: field.prefill, label: field.label, value });
  }
  return [...found.values()];
}

type Change = { column: string; label: string; from: string | null; to: string };

/** The answers on the form that differ from what the patient file has now. */
const fileChanges = (sub: Submission, file: PatientFile): Change[] =>
  fileDetails(sub)
    .map(({ column, label, value }) => ({ column, label, from: file[column as keyof PatientFile], to: value }))
    .filter((c) => c.to !== c.from);

const shown = (c: Change, value: string | null) => (!value ? 'nothing' : c.column === 'date_of_birth' ? formatDateOnly(value) : value);

function answerText(field: Field, value: Answers[string] | undefined): string {
  if (value === undefined || value === '') return 'Not answered';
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
  // Kept here: FileForForm starts anew when the form moves.
  const [fileProblem, setFileProblem] = useState<string | null>(null);

  const file = data?.file;
  const changes = data && file ? fileChanges(data.sub, file) : [];

  async function setStatus(status: 'reviewed' | 'filed') {
    const change = status === 'reviewed'
      ? { status, reviewed_by: session?.user.id, reviewed_at: new Date().toISOString() }
      : { status, filed_at: new Date().toISOString() };
    setProblem(null);
    setNotice(null);
    const { data: rows, error: e } = await backend.from('form_submissions').update(change).eq('id', id).eq('status', data!.sub.status).select('id');
    if (e) return setProblem(errorText(e));
    if (!rows.length) setProblem('This has changed. A colleague may have handled it already.');
    reload();
  }

  async function updateFile() {
    if (!file) return;
    setProblem(null);
    setNotice(null);
    const { data: rows, error: e } = await backend
      .from('patients')
      .update(Object.fromEntries(changes.map((c) => [c.column, c.to])))
      .eq('id', file.id)
      .select('id');
    if (e) return setProblem(errorText(e));
    if (!rows.length) return setProblem('This has changed. Open the patient file and check it.');
    setNotice(changes.length === 1 ? 'Copied 1 detail into the patient file.' : `Copied ${changes.length} details into the patient file.`);
    reload();
  }

  const sub = data?.sub;
  const schema = sub?.form_templates?.schema;
  return (
    <Screen underHeader>
      <Stack.Screen options={{ title: sub?.form_templates?.title ?? 'Form' }} />
      {error && fileProblem ? <Notice tone="error">{fileProblem}</Notice> : null}
      {error ? <Button label="Try again" onPress={reload} /> : null}
      <Loaded loading={loading} error={error}>
        {sub && schema ? (
          <>
            <Card>
              <Body>{`Reference ${sub.reference} · sent ${formatDateTime(sub.created_at)}`}</Body>
              {sub.given_surname ? (
                <Body>{`Filled in on "${sub.forms_devices?.name ?? 'an iPad of the practice'}" for ${sub.given_first_names} ${sub.given_surname}, born ${formatDateOnly(sub.given_birth_date!)}`}</Body>
              ) : null}
              {sub.signed_name ? (
                <Body muted>{`Signed "${sub.signed_name}" at ${formatDateTime(sub.signed_at!)} (${SIGNED_HOW[sub.signature_method ?? ''] ?? 'typed name'})`}</Body>
              ) : null}
              {sub.score !== null ? <Body>{`Score ${sub.score}`}</Body> : null}
              <Text style={styles.hash} selectable>{`SHA-256 ${sub.content_sha256}`}</Text>
              {!sub.patient_id && !sub.given_surname ? <Notice tone="warning">Not linked to a patient file yet. Link the account under Accounts to link.</Notice> : null}
            </Card>
            {sub.given_surname ? (
              <FileForForm
                key={sub.patient_id ?? 'none'}
                form={{ id: sub.id, firstNames: sub.given_first_names!, surname: sub.given_surname, birthDate: sub.given_birth_date! }}
                details={Object.fromEntries(fileDetails(sub).map((d) => [d.column, d.value]))}
                file={file ?? null}
                problem={fileProblem}
                onProblem={setFileProblem}
                onMoved={() => {
                  setNotice(null);
                  reload();
                }}
              />
            ) : null}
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
            {problem ? <Notice tone="error">{problem}</Notice> : null}
            {notice ? <Notice tone="success">{notice}</Notice> : null}
            {file ? (
              <>
                {changes.length ? (
                  <ConfirmButton label="Copy details into the patient file" question={`Change these details in the file of ${fullName(file)}?`} confirmLabel="Yes, change them" onConfirm={updateFile}>
                    {changes.map((c) => (
                      <View key={c.column} style={styles.pair}>
                        <Text style={styles.q}>{c.label}</Text>
                        <Text style={styles.a}>{`${shown(c, c.from)} → ${shown(c, c.to)}`}</Text>
                      </View>
                    ))}
                  </ConfirmButton>
                ) : (
                  <Body muted>The patient file already has the details on this form.</Body>
                )}
                <Button label="Open the patient file" variant="secondary" onPress={() => router.push({ pathname: '/patient/[id]', params: { id: file.id } })} />
              </>
            ) : null}
            {sub.given_surname && !sub.patient_id ? (
              // Possible, for a form that belongs to nobody, but not by accident: it leaves the list of new forms.
              sub.status === 'submitted' ? (
                <ConfirmButton
                  label="Mark as reviewed without a file"
                  question="This form is in no patient's file yet. Mark it as reviewed anyway? It then leaves the list of new forms. Only do this when it belongs to no patient."
                  confirmLabel="Yes, without a file"
                  onConfirm={() => setStatus('reviewed')}
                />
              ) : null
            ) : (
              <>
                {sub.status === 'submitted' ? <Button label="Mark as reviewed" onPress={() => setStatus('reviewed')} /> : null}
                {sub.status !== 'filed' ? <Button label="Mark as filed in GoodX" variant="secondary" onPress={() => setStatus('filed')} /> : null}
              </>
            )}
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
