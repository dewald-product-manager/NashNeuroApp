import { useState } from 'react';
import { router } from 'expo-router';

import { Button } from '@/components/Button';
import { CodeStep } from '@/components/CodeStep';
import { TextField } from '@/components/inputs';
import { Screen } from '@/components/Screen';
import { Body, Notice } from '@/components/ui';
import { checkField, tidyField } from '@/forms/field-rules';
import { errorText } from '@/lib/data';
import { backend } from '@/lib/backend';

/** Sends a code; once it is accepted, the app asks for a new password (new-password.tsx). */
export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [invalid, setInvalid] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [lastSent, setLastSent] = useState<string | null>(null);

  async function send() {
    const address = tidyField('email', email);
    const wrong = address ? checkField('email', address) : 'Enter your email address.';
    setInvalid(wrong);
    if (wrong) return;
    setBusy(true);
    setProblem(null);
    const { error } = await backend.auth.forgotPassword(address);
    setBusy(false);
    // The answer is the same whether or not the address has an account.
    // Asked again too soon: the code sent a moment ago still works, so go on to where it is typed.
    const tooSoon = error?.code === 'over_email_send_rate_limit' && address === lastSent;
    if (error && !tooSoon) return setProblem(errorText(error));
    setLastSent(address);
    setSentTo(address);
  }

  if (sentTo) return <CodeStep title="Check your email" kind="recovery" email={sentTo} onBack={() => setSentTo(null)} />;

  return (
    <Screen title="Forgot your password?">
      <Body>Enter the email address of your account. We will send you a code to choose a new password.</Body>
      <TextField id="email" label="Email" value={email} onChangeText={setEmail} error={invalid} autoComplete="email" keyboardType="email-address" autoCapitalize="none" />
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      <Button label="Send the code" onPress={send} busy={busy} />
      <Button label="Back to sign in" variant="secondary" onPress={() => router.back()} />
    </Screen>
  );
}
