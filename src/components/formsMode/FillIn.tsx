import { useRef, useState } from 'react';
import * as Crypto from 'expo-crypto';

import { Button } from '@/components/Button';
import { ConfirmButton } from '@/components/ConfirmButton';
import { DateField, TextField } from '@/components/inputs';
import { Screen } from '@/components/Screen';
import { Body, Card, Heading, Notice } from '@/components/ui';
import { prefillAnswers } from '@/forms/engine';
import { checkField, tidyField } from '@/forms/field-rules';
import { FormView, type FormResult } from '@/forms/FormView';
import type { FormTemplate } from '@/forms/types';
import { backend } from '@/lib/backend';
import { errorText } from '@/lib/data';
import { typedToIso } from '@/lib/format';

type Who = { firstNames: string; surname: string; birth: string };

/**
 * One patient, one form: first who they are, then the questions. Everything typed lives in this component only, so
 * it is gone as soon as the component is. Nothing is kept on the iPad.
 */
export function FillIn({ form, onTyped, onSent, onStop }: {
  form: FormTemplate; onTyped: () => void; onSent: (reference: string) => void; onStop: () => void;
}) {
  const [who, setWho] = useState<Who>({ firstNames: '', surname: '', birth: '' });
  const [errors, setErrors] = useState<Partial<Who>>({});
  const [started, setStarted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // The answer to a form that was sent got lost, so the practice may have it.
  const [maybeSent, setMaybeSent] = useState(false);
  const attempt = useRef({ of: '', key: '' });

  const set = (key: keyof Who) => (value: string) => {
    onTyped();
    setWho((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  function start() {
    const wrong: Partial<Who> = {};
    const first = !who.firstNames.trim() ? 'Fill in your first names.' : checkField('name', who.firstNames);
    const last = !who.surname.trim() ? 'Fill in your surname.' : checkField('name', who.surname);
    const birth = checkField('dob', who.birth) || (typedToIso(who.birth) ? '' : 'Write your date of birth as DD / MM / YYYY.');
    if (first) wrong.firstNames = first;
    if (last) wrong.surname = last;
    if (birth) wrong.birth = birth;
    setErrors(wrong);
    if (!Object.keys(wrong).length) setStarted(true);
  }

  const first = tidyField('name', who.firstNames);
  const last = tidyField('name', who.surname);

  async function send({ answers, signedName }: FormResult) {
    setProblem(null);
    setBusy(true);
    // Sending the same answers again after a lost connection keeps one form; changed answers are a new one.
    const content = JSON.stringify([who, answers, signedName]);
    if (attempt.current.of !== content) attempt.current = { of: content, key: Crypto.randomUUID() };
    const { reference, error } = await backend.formsMode.send({
      template_id: form.id, attempt: attempt.current.key, first_names: first, surname: last, birth_date: typedToIso(who.birth)!,
      answers, signed_name: signedName,
    });
    setBusy(false);
    if (reference) return onSent(reference);
    const unanswered = error?.code === 'no_connection' || error?.code === 'too_slow';
    if (unanswered) setMaybeSent(true);
    setProblem(unanswered
      // It may have arrived, so it must not say that it was not sent.
      ? 'No answer came back, so the form may or may not have reached the practice. Your answers are still here. Press Send again without changing anything: it will not arrive twice. If that does not work, ask reception before you start over.'
      : errorText(error));
  }

  if (!started) {
    return (
      <Screen title={form.title}>
        <Card>
          <Heading>Who is this form for?</Heading>
          <Body muted>Fill in the details of the patient, so the practice puts the form in the right file.</Body>
          <TextField id="who-first" label="First names" value={who.firstNames} onChangeText={set('firstNames')} error={errors.firstNames} autoCapitalize="words" maxLength={100} required />
          <TextField id="who-last" label="Surname" value={who.surname} onChangeText={set('surname')} error={errors.surname} autoCapitalize="words" maxLength={100} required />
          <DateField id="who-birth" label="Date of birth" value={who.birth} onChangeText={set('birth')} error={errors.birth} required />
        </Card>
        <Button label="Continue" onPress={start} />
        <Button label="Go back" variant="secondary" onPress={onStop} />
      </Screen>
    );
  }

  return (
    <Screen title={form.title}>
      <Body muted>{`For ${first} ${last}`}</Body>
      <FormView
        schema={form.schema}
        initialAnswers={prefillAnswers(form.schema, { first_names: first, surname: last, full_name: `${first} ${last}`, date_of_birth: typedToIso(who.birth) })}
        submitLabel="Send to the practice"
        busy={busy}
        atPractice
        onChange={onTyped}
        onSubmit={send}
      />
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      {busy ? null : (
        <ConfirmButton
          label="Stop and clear my answers"
          question={maybeSent
            ? 'The practice may already have this form. Ask reception before you clear it. Everything you typed on this form is removed.'
            : 'Stop without sending? Everything you typed on this form is removed.'}
          confirmLabel="Yes, clear it"
          variant="danger"
          onConfirm={onStop}
        />
      )}
    </Screen>
  );
}
