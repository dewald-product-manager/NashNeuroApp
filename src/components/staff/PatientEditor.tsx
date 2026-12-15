import { useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/Button';
import { DateField, TextField } from '@/components/inputs';
import { Chips, Heading, Notice } from '@/components/ui';
import { checkField, tidyField } from '@/forms/field-rules';
import { errorText } from '@/lib/data';
import { isoToTyped, typedToIso } from '@/lib/format';
import { fullName, type PatientFile } from '@/lib/patient';
import { supabase } from '@/lib/supabase';
import { spacing } from '@/theme';

type Key = keyof PatientFile;
const FIELDS: { key: Key; label: string; rule?: string; multiline?: boolean; group: string }[] = [
  { key: 'title', label: 'Title', group: 'Patient' },
  { key: 'first_names', label: 'First names', rule: 'name', group: 'Patient' },
  { key: 'surname', label: 'Surname', rule: 'name', group: 'Patient' },
  { key: 'id_number', label: 'ID or passport number', rule: 'idOrPassport', group: 'Patient' },
  { key: 'date_of_birth', label: 'Date of birth', rule: 'dob', group: 'Patient' },
  { key: 'mobile', label: 'Cell number', rule: 'mobile', group: 'Contact' },
  { key: 'email', label: 'Email', rule: 'email', group: 'Contact' },
  { key: 'address', label: 'Home address', multiline: true, group: 'Contact' },
  { key: 'medical_aid_scheme', label: 'Medical aid', group: 'Medical aid' },
  { key: 'medical_aid_plan', label: 'Plan', group: 'Medical aid' },
  { key: 'medical_aid_number', label: 'Membership number', rule: 'member', group: 'Medical aid' },
  { key: 'dependant_code', label: 'Dependant code', rule: 'dependantCode', group: 'Medical aid' },
  { key: 'main_member', label: 'Main member', rule: 'name', group: 'Medical aid' },
  { key: 'referring_doctor', label: 'Referring doctor', group: 'Practice' },
  { key: 'goodx_reference', label: 'GoodX account', group: 'Practice' },
];

/** Reception edits the patient file (or creates one when `file` is null). `onSaved` gets the file to show next. */
export function PatientEditor({ file, onSaved }: { file: PatientFile | null; onSaved: (id: string) => void }) {
  const [values, setValues] = useState<Record<string, string>>(
    Object.fromEntries(FIELDS.map((f) => [f.key, f.key === 'date_of_birth' ? isoToTyped(file?.date_of_birth) : String(file?.[f.key] ?? '')])),
  );
  const [sex, setSex] = useState<PatientFile['sex']>(file?.sex ?? null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [existing, setExisting] = useState<PatientFile | null>(null);

  async function save() {
    setProblem(null);
    setExisting(null);
    const found: Record<string, string> = {};
    for (const f of FIELDS) {
      const p = f.rule ? checkField(f.rule, values[f.key]) : '';
      if (p) found[f.key] = p;
    }
    if (!values.surname?.trim()) found.surname = 'A surname is needed.';
    if (values.date_of_birth?.trim() && !typedToIso(values.date_of_birth)) found.date_of_birth ??= 'Write the date of birth as DD / MM / YYYY.';
    setErrors(found);
    if (Object.keys(found).length) return setProblem('Not saved yet. Put right the answers marked in red above.');
    const row: Record<string, unknown> = { sex };
    for (const f of FIELDS) {
      const raw = values[f.key]?.trim() ?? '';
      row[f.key] = !raw ? null : f.key === 'date_of_birth' ? typedToIso(raw) : f.rule ? tidyField(f.rule, raw) : raw;
    }
    setBusy(true);
    if (!file && row.id_number) {
      const { data: same, error: e } = await supabase.from('patients').select('*').eq('id_number', row.id_number).limit(1);
      if (e || same.length) {
        setBusy(false);
        return e ? setProblem(errorText(e)) : setExisting(same[0] as PatientFile);
      }
    }
    const query = file
      ? supabase.from('patients').update(row).eq('id', file.id).select('id').single()
      : supabase.from('patients').insert(row).select('id').single();
    const { data, error } = await query;
    setBusy(false);
    if (error || !data) return setProblem(errorText(error));
    onSaved((data as { id: string }).id);
  }

  return (
    <View style={{ gap: spacing.sm }}>
      {FIELDS.map((f, i) => (
        <View key={f.key} style={{ gap: spacing.sm }}>
          {i === 0 || FIELDS[i - 1]!.group !== f.group ? <Heading>{f.group}</Heading> : null}
          {f.key === 'date_of_birth' ? (
            <DateField
              id={`edit-${f.key}`}
              label={f.label}
              value={values[f.key] ?? ''}
              onChangeText={(v) => setValues((prev) => ({ ...prev, [f.key]: v }))}
              error={errors[f.key]}
            />
          ) : (
            <TextField
              id={`edit-${f.key}`}
              label={f.label}
              value={values[f.key] ?? ''}
              multiline={f.multiline}
              onChangeText={(v) => setValues((prev) => ({ ...prev, [f.key]: v }))}
              error={errors[f.key]}
              autoCapitalize={f.rule === 'email' ? 'none' : 'words'}
            />
          )}
          {f.key === 'date_of_birth' ? (
            <Chips
              label="Sex"
              options={[{ value: 'female', label: 'Female' }, { value: 'male', label: 'Male' }, { value: 'other', label: 'Other' }]}
              value={sex}
              onChange={(v) => setSex(v as PatientFile['sex'])}
            />
          ) : null}
        </View>
      ))}
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      {existing ? (
        <>
          <Notice tone="warning">{`There is already a file with this ID number: ${fullName(existing)}. Nothing was saved.`}</Notice>
          <Button label={`Open the file of ${fullName(existing)}`} variant="secondary" onPress={() => onSaved(existing.id)} />
        </>
      ) : null}
      <Button label="Save the patient file" onPress={save} busy={busy} />
    </View>
  );
}
