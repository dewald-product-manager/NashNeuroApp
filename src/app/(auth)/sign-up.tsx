import { useState } from 'react';
import { Linking } from 'react-native';
import { router } from 'expo-router';

import { Button } from '@/components/Button';
import { CodeStep } from '@/components/CodeStep';
import { TextField } from '@/components/inputs';
import { PasswordField } from '@/components/PasswordField';
import { Screen } from '@/components/Screen';
import { Body, Notice } from '@/components/ui';
import { checkField, tidyField } from '@/forms/field-rules';
import { passwordProblem } from '@/lib/accountRules';
import { errorText } from '@/lib/data';
import { supabase } from '@/lib/supabase';

const PRIVACY_URL = 'https://www.nashneurospine.co.za/privacy';

/**
 * Creates a patient account. Every new account is a patient with nothing on file;
 * reception links it to a patient file, and only an admin can make it a staff account.
 */
export default function SignUp() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ name?: string; email?: string; password?: string }>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  // A corrected field stops showing its old error.
  const change = (field: keyof typeof errors, set: (v: string) => void) => (v: string) => {
    set(v);
    setErrors((all) => ({ ...all, [field]: undefined }));
  };

  async function create() {
    const fullName = tidyField('name', name);
    const address = tidyField('email', email);
    const found = {
      name: fullName ? checkField('name', fullName) : 'Enter your name.',
      email: address ? checkField('email', address) : 'Enter your email address.',
      password: passwordProblem(password),
    };
    setErrors(found);
    if (found.name || found.email || found.password) return;

    setBusy(true);
    setProblem(null);
    const { error } = await supabase.auth.signUp({ email: address, password, options: { data: { full_name: fullName } } });
    setBusy(false);
    if (error) return setProblem(errorText(error));
    // Shown for every address: the server does not say when one already has an account.
    setSentTo(address);
  }

  if (sentTo) return <CodeStep title="Confirm your email" kind="email" email={sentTo} onBack={() => setSentTo(null)} />;

  return (
    <Screen title="Create an account">
      <Body>For patients of the practice. Afterwards, reception links your account to your patient file.</Body>
      <TextField id="name" label="Name and surname" value={name} onChangeText={change('name', setName)} error={errors.name} autoComplete="name" autoCapitalize="words" />
      <TextField id="email" label="Email" value={email} onChangeText={change('email', setEmail)} error={errors.email} autoComplete="email" keyboardType="email-address" autoCapitalize="none" />
      <PasswordField label="Password" value={password} onChangeText={change('password', setPassword)} error={errors.password} />
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      <Button label="Create account" onPress={create} busy={busy} />
      <Body muted>We use your name and email to set up your account and to send you codes and security notices.</Body>
      <Button label="Read the privacy notice" variant="secondary" onPress={() => Linking.openURL(PRIVACY_URL)} />
      <Button label="I already have an account" variant="secondary" onPress={() => router.back()} />
    </Screen>
  );
}
