import { useState } from 'react';

import { Button } from '@/components/Button';
import { PasswordField } from '@/components/PasswordField';
import { Screen } from '@/components/Screen';
import { Body, Notice } from '@/components/ui';
import { passwordProblem } from '@/lib/accountRules';
import { errorText } from '@/lib/data';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';

/** The last step of "forgot your password": the emailed code has signed the person in. */
export default function NewPassword() {
  const { passwordChosen, signOut } = useAuth();
  const [password, setPassword] = useState('');
  const [invalid, setInvalid] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function save() {
    const wrong = passwordProblem(password);
    setInvalid(wrong);
    if (wrong) return;
    setBusy(true);
    setProblem(null);
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      setBusy(false);
      return setProblem(errorText(error));
    }
    // Whoever else was signed in with the old password is signed out.
    await supabase.auth.signOut({ scope: 'others' });
    passwordChosen();
  }

  return (
    <Screen title="Choose a new password">
      <Body>Your other phones, tablets and browsers will be signed out.</Body>
      <PasswordField label="New password" value={password} onChangeText={setPassword} error={invalid} />
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      <Button label="Save and continue" onPress={save} busy={busy} />
      <Button label="Cancel and sign out" variant="secondary" onPress={signOut} />
    </Screen>
  );
}
