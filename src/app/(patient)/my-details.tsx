import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';

import { Button } from '@/components/Button';
import { TextField } from '@/components/inputs';
import { Screen } from '@/components/Screen';
import { Body, Heading, Loaded, Notice } from '@/components/ui';
import { checkField, tidyField } from '@/forms/field-rules';
import { errorText, useLoad } from '@/lib/data';
import { loadMyFile, type PatientFile } from '@/lib/patient';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import { spacing } from '@/theme';

// The details a patient may correct themselves (update_my_details on the server), with the website's rule for each.
const FIELDS: { key: keyof PatientFile; label: string; rule?: string; multiline?: boolean; group: string }[] = [
  { key: 'email', label: 'Email', rule: 'email', group: 'Contact' },
  { key: 'mobile', label: 'Cell number', rule: 'mobile', group: 'Contact' },
  { key: 'address', label: 'Home address', multiline: true, group: 'Contact' },
  { key: 'medical_aid_scheme', label: 'Medical aid', group: 'Medical aid' },
  { key: 'medical_aid_plan', label: 'Plan or option', group: 'Medical aid' },
  { key: 'medical_aid_number', label: 'Membership number', rule: 'member', group: 'Medical aid' },
  { key: 'dependant_code', label: 'Dependant code', rule: 'dependantCode', group: 'Medical aid' },
  { key: 'main_member', label: "Main member's full name", rule: 'name', group: 'Medical aid' },
  { key: 'next_of_kin_name', label: 'Full name', rule: 'name', group: 'Next of kin' },
  { key: 'next_of_kin_relationship', label: 'Relationship', group: 'Next of kin' },
  { key: 'next_of_kin_phone', label: 'Telephone', rule: 'phone', group: 'Next of kin' },
];

function DetailsForm({ file }: { file: PatientFile }) {
  // What the form opened with, even if the file loads again meanwhile: only the person's own changes are sent.
  const [before] = useState<Record<string, string>>(() =>
    Object.fromEntries(FIELDS.map((f) => [f.key, String(file[f.key] ?? '')])),
  );
  const [values, setValues] = useState(before);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function save() {
    setProblem(null);
    const found: Record<string, string> = {};
    for (const f of FIELDS) {
      const p = f.rule ? checkField(f.rule, values[f.key]) : '';
      if (p) found[f.key] = p;
    }
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    // A cleared field goes as '': the server leaves out only what is not sent.
    const details = Object.fromEntries(
      FIELDS.filter((f) => values[f.key] !== before[f.key]).map((f) => [f.key, f.rule ? tidyField(f.rule, values[f.key]) : values[f.key]!.trim()]),
    );
    const { error } = await supabase.rpc('update_my_details', { p_patient: file.id, p_details: details });
    setBusy(false);
    if (error) return setProblem(errorText(error));
    router.back();
  }

  return (
    <>
      <Body muted>To change your name, ID number or date of birth, message the practice: they need to see your ID.</Body>
      {FIELDS.map((f, i) => (
        <View key={f.key} style={{ gap: spacing.sm }}>
          {i === 0 || FIELDS[i - 1]!.group !== f.group ? <Heading>{f.group}</Heading> : null}
          <TextField
            id={f.key}
            label={f.label}
            value={values[f.key] ?? ''}
            multiline={f.multiline}
            onChangeText={(v) => setValues((prev) => ({ ...prev, [f.key]: v }))}
            onBlur={() => {
              if (f.rule) setErrors((prev) => ({ ...prev, [f.key]: checkField(f.rule!, values[f.key]) }));
            }}
            error={errors[f.key] || undefined}
            autoCapitalize={f.rule === 'email' ? 'none' : 'sentences'}
          />
        </View>
      ))}
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      <Button label="Save" onPress={save} busy={busy} />
    </>
  );
}

export default function MyDetails() {
  const { session } = useAuth();
  const userId = session?.user.id ?? '';
  const { data, loading, error } = useLoad(() => loadMyFile(userId), userId);
  return (
    <Screen underHeader>
      <Loaded loading={loading} error={error}>
        {data?.file ? <DetailsForm file={data.file} /> : <Notice>Your account is not linked to a patient file yet.</Notice>}
      </Loaded>
    </Screen>
  );
}
