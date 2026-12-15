import { useState } from 'react';
import { router } from 'expo-router';

import { Button } from '@/components/Button';
import { DateField, TextField } from '@/components/inputs';
import { Screen } from '@/components/Screen';
import { Body, Notice } from '@/components/ui';
import { checkField, crossCheck, tidyField } from '@/forms/field-rules';
import { errorText } from '@/lib/data';
import { typedToIso } from '@/lib/format';
import { supabase } from '@/lib/supabase';

type Values = { firstNames: string; surname: string; idNumber: string; dob: string; mobile: string };
const RULES: Record<keyof Values, string> = { firstNames: 'name', surname: 'name', idNumber: 'idOrPassport', dob: 'dob', mobile: 'mobile' };

/** Asks the practice to match this account to the person's patient file. Staff check it before anything clinical shows. */
export default function LinkAccount() {
  const [values, setValues] = useState<Values>({ firstNames: '', surname: '', idNumber: '', dob: '', mobile: '' });
  const [errors, setErrors] = useState<Partial<Record<keyof Values, string>>>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const set = (key: keyof Values) => (v: string) => setValues((prev) => ({ ...prev, [key]: v }));
  const check = (key: keyof Values) => () => setErrors((prev) => ({ ...prev, [key]: checkField(RULES[key], values[key]) || undefined }));

  async function send() {
    const found: Partial<Record<keyof Values, string>> = {};
    for (const key of Object.keys(RULES) as (keyof Values)[]) {
      const problemText = checkField(RULES[key], values[key]);
      if (problemText) found[key] = problemText;
    }
    if (!values.firstNames.trim()) found.firstNames = 'Fill this in to continue.';
    if (!values.surname.trim()) found.surname = 'Fill this in to continue.';
    if (!values.idNumber.trim()) found.idNumber = 'Fill this in to continue.';
    if (!values.dob.trim()) found.dob = 'Fill this in to continue.';
    const birth = typedToIso(values.dob);
    if (!birth) found.dob ??= 'Write the date of birth as DD / MM / YYYY, for example 27 / 03 / 1985.';
    Object.assign(found, crossCheck({ idNumber: values.idNumber, dob: values.dob }));
    setErrors(found);
    if (Object.values(found).some(Boolean)) return;

    setBusy(true);
    setProblem(null);
    const { error } = await supabase.from('account_link_requests').insert({
      first_names: tidyField('name', values.firstNames),
      surname: tidyField('name', values.surname),
      id_number: tidyField('idOrPassport', values.idNumber),
      date_of_birth: birth,
      mobile: values.mobile ? tidyField('mobile', values.mobile) : null,
    });
    setBusy(false);
    if (error) {
      setProblem(/duplicate|unique/i.test(error.message) ? 'You have already asked. The practice will link your account soon.' : errorText(error));
      return;
    }
    setSent(true);
  }

  if (sent) {
    return (
      <Screen underHeader>
        <Notice tone="success">Thank you. The practice will check your details and link your account, usually within one working day.</Notice>
        <Button label="Done" onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen underHeader>
      <Body>
        Give the details the practice has for you. Reception compares them with your patient file before linking it,
        so nobody else can see your records.
      </Body>
      <TextField id="firstNames" label="First names" value={values.firstNames} onChangeText={set('firstNames')} onBlur={check('firstNames')} error={errors.firstNames} autoCapitalize="words" autoComplete="given-name" required />
      <TextField id="surname" label="Surname" value={values.surname} onChangeText={set('surname')} onBlur={check('surname')} error={errors.surname} autoCapitalize="words" autoComplete="family-name" required />
      <TextField id="idNumber" label="ID or passport number" value={values.idNumber} onChangeText={set('idNumber')} onBlur={check('idNumber')} error={errors.idNumber} autoCapitalize="characters" required />
      <DateField id="dob" label="Date of birth" value={values.dob} onChangeText={set('dob')} onBlur={check('dob')} error={errors.dob} required />
      <TextField id="mobile" label="Cell number" keyboardType="phone-pad" value={values.mobile} onChangeText={set('mobile')} onBlur={check('mobile')} error={errors.mobile} autoComplete="tel" />
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      <Button label="Ask the practice to link my account" onPress={send} busy={busy} />
    </Screen>
  );
}
