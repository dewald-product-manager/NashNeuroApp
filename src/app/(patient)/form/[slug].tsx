import { useRef, useState } from 'react';
import { Alert, Platform } from 'react-native';
import { router, Stack, useLocalSearchParams, usePreventRemove } from 'expo-router';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { Body, Card, Heading, Loaded, Notice } from '@/components/ui';
import { FormView, type FormResult } from '@/forms/FormView';
import { prefillAnswers } from '@/forms/engine';
import type { FormTemplate } from '@/forms/types';
import { errorText, must, useLoad } from '@/lib/data';
import { deviceProblem } from '@/lib/deviceAuth';
import { uploadDocument } from '@/lib/files';
import { loadMyFile } from '@/lib/patient';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';

async function loadForm(slug: string, userId: string, email: string, fullName: string | null) {
  const [templates, mine] = await Promise.all([
    must(
      supabase
        .from('form_templates')
        .select('id, slug, version, kind, title, description, schema, available_to_patients')
        .eq('slug', slug)
        .eq('active', true)
        .order('version', { ascending: false })
        .limit(1),
    ),
    loadMyFile(userId),
  ]);
  const template = (templates as FormTemplate[])[0];
  if (!template) throw new Error('This form is no longer in use.');
  const known = { ...(mine.file ?? {}), email: mine.file?.email ?? email, full_name: fullName };
  return { template, patientId: mine.file?.id ?? null, initial: prefillAnswers(template.schema, known) };
}

export default function FillForm() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { session, profile } = useAuth();
  const userId = session?.user.id ?? '';
  const { data, loading, error } = useLoad(
    () => loadForm(slug, userId, session?.user.email ?? '', profile?.full_name ?? null),
    `${slug}:${userId}`,
  );
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [sentRef, setSentRef] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  // Files that arrived before the form itself failed: trying again must not send them twice.
  const uploaded = useRef(new Map<string, string>());

  // Not on the web, where Alert shows nothing and the person could not leave.
  usePreventRemove(started && !sentRef && Platform.OS !== 'web', ({ repeat }) => {
    Alert.alert('Leave without sending?', 'Your answers are not saved.', [
      { text: 'Stay', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: () => {
          setStarted(false);
          repeat();
        },
      },
    ]);
  });

  async function send({ answers, signedName, files }: FormResult) {
    if (!data) return;
    setProblem(null);
    const refused = signedName ? await deviceProblem('Confirm it is you to sign this form') : null;
    if (refused) return setProblem(refused);
    setBusy(true);
    try {
      // Files first, so the form can list what was attached.
      const attached: Record<string, string[]> = {};
      for (const [fieldId, list] of Object.entries(files)) {
        attached[fieldId] = [];
        for (const file of list) {
          const id =
            uploaded.current.get(file.uri) ??
            (await uploadDocument({ file, by: 'patient', userId, patientId: data.patientId, category: 'other' }));
          uploaded.current.set(file.uri, id);
          attached[fieldId].push(id);
        }
      }
      const { data: row, error: insertError } = await supabase
        .from('form_submissions')
        .insert({
          template_id: data.template.id,
          patient_id: data.patientId,
          answers: { ...answers, ...attached },
          signed_name: signedName,
          signature_method: signedName ? 'typed_name_device_auth' : null,
        })
        .select('reference')
        .single();
      if (insertError) throw insertError;
      setSentRef((row as { reference: string }).reference);
    } catch (e) {
      setProblem(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen underHeader>
      <Stack.Screen options={{ title: data?.template.title ?? 'Form' }} />
      <Loaded loading={loading} error={error}>
        {sentRef ? (
          <Card tone="highlight">
            <Heading>Sent to the practice</Heading>
            <Body>Your reference is {sentRef}. A copy is kept under Forms, in the Sent list.</Body>
            <Button label="Done" onPress={() => router.back()} />
          </Card>
        ) : data ? (
          <>
            {data.template.description ? <Body muted>{data.template.description}</Body> : null}
            {problem ? <Notice tone="error">{problem}</Notice> : null}
            <FormView
              schema={data.template.schema}
              initialAnswers={data.initial}
              submitLabel="Send to the practice"
              busy={busy}
              onChange={() => setStarted(true)}
              onSubmit={send}
            />
            {problem ? <Notice tone="error">{problem}</Notice> : null}
          </>
        ) : null}
      </Loaded>
    </Screen>
  );
}
