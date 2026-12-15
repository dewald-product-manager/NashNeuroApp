import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Checkbox, DateField, FieldError, Scale, TextField } from '@/components/inputs';
import { Body, Card, Chips, Heading, Notice } from '@/components/ui';
import { photosApart, pickFiles, pickPhotos, type PickedFile } from '@/lib/files';
import { useTablet } from '@/lib/useTablet';
import { colors, spacing } from '@/theme';
import { checkField } from './field-rules';
import { finalAnswers, isVisible, needsSignature, problemWith, validate } from './engine';
import { optionLabel, optionValue, type Answers, type Field, type FormSchema } from './types';

export type FormResult = { answers: Answers; signedName: string | null; files: Record<string, PickedFile[]> };

type Props = {
  schema: FormSchema;
  initialAnswers?: Answers;
  submitLabel?: string;
  busy?: boolean;
  /** Filled in on an iPad of the practice, whose fingerprint or passcode says nothing about this person. */
  atPractice?: boolean;
  /** Called on every change the person makes, so the screen knows there is something to lose. */
  onChange?: () => void;
  onSubmit: (result: FormResult) => void;
};

/** Short answers sit two to a row on a tablet. */
const SHORT: Field['type'][] = ['text', 'email', 'tel', 'date'];

const KEYBOARD = { numeric: 'number-pad', phone: 'phone-pad' } as const;

/**
 * Shows a form from its JSON schema and checks every answer with the
 * website's own rules: on leaving a field, and all together on sending.
 */
export function FormView({ schema, initialAnswers = {}, submitLabel = 'Send', busy = false, atPractice = false, onChange, onSubmit }: Props) {
  const [answers, setAnswers] = useState<Answers>(initialAnswers);
  const [files, setFiles] = useState<Record<string, PickedFile[]>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [signedName, setSignedName] = useState('');
  const [fileProblem, setFileProblem] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const signing = needsSignature(schema);
  const tablet = useTablet();

  const set = (id: string, value: Answers[string]) => {
    onChange?.();
    setAnswers((prev) => ({ ...prev, [id]: value }));
    // Once a problem is shown, it goes away as soon as it is put right.
    if (errors[id]) setErrors(({ [id]: _gone, ...rest }) => rest);
  };
  const check = (field: Field) => {
    const problem = problemWith(field, answers);
    setErrors((prev) => {
      const { [field.id]: _old, ...rest } = prev;
      return problem ? { ...rest, [field.id]: problem } : rest;
    });
  };

  const signatureProblem = () => {
    if (!signing) return '';
    if (!signedName.trim()) return 'Type your full name to sign.';
    return checkField('name', signedName);
  };

  function submit() {
    setTried(true);
    const found = validate(schema, answers);
    const sig = signatureProblem();
    if (sig) found.__signature = sig;
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    const visibleUploads = Object.fromEntries(
      Object.entries(files).filter(([id]) => {
        const field = schema.sections.flatMap((s) => s.fields).find((f) => f.id === id);
        return field ? isVisible(field, answers) : false;
      }),
    );
    onSubmit({ answers: finalAnswers(schema, answers), signedName: signing ? signedName.trim() : null, files: visibleUploads });
  }

  async function addFiles(fieldId: string, pick: typeof pickPhotos) {
    setFileProblem(null);
    const { files: picked, problem } = await pick();
    if (problem) setFileProblem(problem);
    if (picked.length) {
      onChange?.();
      setFiles((prev) => ({ ...prev, [fieldId]: [...(prev[fieldId] ?? []), ...picked].slice(0, 8) }));
    }
  }

  const renderField = (field: Field) => {
    if (!isVisible(field, answers)) return null;
    const error = errors[field.id];
    const value = answers[field.id];
    switch (field.type) {
      case 'text':
      case 'email':
      case 'tel':
      case 'textarea':
        return (
          <TextField
            key={field.id}
            id={field.id}
            label={field.label}
            help={field.help}
            required={field.required}
            value={typeof value === 'string' ? value : ''}
            onChangeText={(v) => set(field.id, v)}
            onBlur={() => check(field)}
            error={error}
            placeholder={field.placeholder}
            multiline={field.type === 'textarea'}
            maxLength={field.maxLength}
            keyboardType={
              field.type === 'email' ? 'email-address'
                : field.type === 'tel' ? 'phone-pad'
                  // A passport number has letters, which the number keyboard cannot type.
                  : field.keyboard && field.rule !== 'idOrPassport' ? KEYBOARD[field.keyboard] : 'default'
            }
            autoCapitalize={
              field.type === 'email' ? 'none'
                : field.rule === 'name' ? 'words'
                  : field.rule === 'idOrPassport' ? 'characters' : 'sentences'
            }
          />
        );
      case 'date':
        return (
          <DateField
            key={field.id}
            id={field.id}
            label={field.label}
            help={field.help}
            required={field.required}
            value={typeof value === 'string' ? value : ''}
            onChangeText={(v) => set(field.id, v)}
            onBlur={() => check(field)}
            error={error}
          />
        );
      case 'radio':
      case 'select':
        return (
          <View key={field.id} style={styles.field}>
            <Text style={styles.label}>
              {field.label}
              {field.required ? <Text style={styles.required}> (required)</Text> : null}
            </Text>
            {field.help ? <Body muted>{field.help}</Body> : null}
            <Chips
              label={field.label}
              options={field.options.map((o) => ({ value: optionValue(o), label: optionLabel(o) }))}
              value={typeof value === 'string' ? value : null}
              onChange={(v) => set(field.id, v)}
            />
            {error ? <FieldError text={error} /> : null}
          </View>
        );
      case 'checkbox':
        return (
          <View key={field.id} style={styles.field}>
            <Text style={styles.label}>{field.label}</Text>
            <Checkbox label={field.checkLabel} checked={value === true} onChange={(v) => set(field.id, v)} error={error} />
          </View>
        );
      case 'consent':
        return (
          <Checkbox key={field.id} label={field.text} checked={value === true} onChange={(v) => set(field.id, v)} error={error} />
        );
      case 'scale':
        return (
          <Scale
            key={field.id}
            label={field.label}
            min={field.min}
            max={field.max}
            minLabel={field.minLabel}
            maxLabel={field.maxLabel}
            required={field.required}
            value={typeof value === 'number' ? value : null}
            onChange={(v) => set(field.id, v)}
            error={error}
          />
        );
      case 'terms':
        return (
          <View key={field.id} style={styles.terms}>
            {field.items.map((item) => (
              <Text key={item} style={styles.termItem}>{`•  ${item}`}</Text>
            ))}
          </View>
        );
      case 'note':
        return (
          <View key={field.id} style={styles.field}>
            {field.label ? <Text style={styles.label}>{field.label}</Text> : null}
            <Body muted>{field.text}</Body>
          </View>
        );
      case 'upload': {
        const chosen = files[field.id] ?? [];
        return (
          <View key={field.id} style={styles.field}>
            <Text style={styles.label}>{field.label}</Text>
            {field.help ? <Body muted>{field.help}</Body> : null}
            {chosen.map((f, i) => (
              <View key={`${f.uri}-${i}`} style={styles.fileRow}>
                <Text style={styles.fileName} numberOfLines={1}>{f.name}</Text>
                <Button
                  label="Remove"
                  variant="secondary"
                  compact
                  onPress={() => setFiles((prev) => ({ ...prev, [field.id]: chosen.filter((_, j) => j !== i) }))}
                />
              </View>
            ))}
            {fileProblem ? <Notice tone="error">{fileProblem}</Notice> : null}
            {chosen.length < 8 ? (
              <>
                <Button label={chosen.length ? 'Add another file' : 'Choose files'} variant="secondary" onPress={() => addFiles(field.id, pickFiles)} />
                {photosApart ? <Button label="Choose photos" variant="secondary" onPress={() => addFiles(field.id, pickPhotos)} /> : null}
              </>
            ) : null}
          </View>
        );
      }
      case 'signature':
        return (
          <Card key={field.id} tone="highlight">
            <Text style={styles.label}>{field.label}</Text>
            <Body>{field.statement}</Body>
            <TextField
              id="signedName"
              label="Type your full name"
              value={signedName}
              onChangeText={(v) => {
                onChange?.();
                setSignedName(v);
                if (errors.__signature) setErrors(({ __signature: _gone, ...rest }) => rest);
              }}
              autoCapitalize="words"
              autoComplete="name"
              error={errors.__signature}
              required
            />
            <Body muted>
              {atPractice
                ? 'Type your own name. Reception knows who was given this iPad.'
                : 'When you send the form, the app will ask for your fingerprint, face or phone PIN to confirm it is you.'}
            </Body>
          </Card>
        );
    }
  };

  const problemCount = Object.keys(errors).length;
  return (
    <View style={styles.form}>
      {schema.intro ? <Body>{schema.intro}</Body> : null}
      {schema.sections.map((section) => {
        const fields = section.fields.filter((f) => isVisible(f, answers));
        if (fields.length === 0) return null;
        return (
          <Card key={section.id}>
            <Heading>{section.title}</Heading>
            {section.description ? <Body muted>{section.description}</Body> : null}
            <View style={[styles.fields, tablet && styles.columns]}>
              {fields.map((f) => (
                // The same wrapper at every width, so turning the tablet never loses the keyboard or the cursor.
                <View key={f.id} style={tablet ? (SHORT.includes(f.type) ? styles.half : styles.whole) : undefined}>
                  {renderField(f)}
                </View>
              ))}
            </View>
          </Card>
        );
      })}
      {tried && problemCount > 0 ? (
        <Notice tone="error">
          {problemCount === 1
            ? 'One answer needs attention. It is marked in red above.'
            : `${problemCount} answers need attention. They are marked in red above.`}
        </Notice>
      ) : null}
      <Button label={submitLabel} onPress={submit} busy={busy} />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.md },
  fields: { gap: spacing.md, marginTop: spacing.xs },
  columns: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start' },
  half: { flexBasis: 240, flexGrow: 1 },
  whole: { width: '100%' },
  field: { gap: spacing.xs },
  label: { fontSize: 16, fontWeight: '600', color: colors.text },
  required: { fontWeight: '400', color: colors.slate, fontSize: 14 },
  terms: { gap: spacing.xs, padding: spacing.sm, backgroundColor: colors.surface, borderRadius: 8 },
  termItem: { fontSize: 15, lineHeight: 22, color: colors.text },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  fileName: { flex: 1, fontSize: 15, color: colors.text },
});
