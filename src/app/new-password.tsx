import { useState } from 'react';

import { Button } from '@/components/Button';
import { PasswordField } from '@/components/PasswordField';
import { Screen } from '@/components/Screen';
import { Body, Notice } from '@/components/ui';
import { passwordProblem } from '@/lib/accountRules';
import { errorText } from '@/lib/data';
import { backend } from '@/lib/backend';
import { useAuth } from '@/providers/AuthProvider';

/** The last step of "forgot your password": the emailed code has signed the person in. */
export default function NewPassword() {
  const { signOut } = useAuth();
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
    const { error } = await backend.auth.choosePassword(password);
    // When it worked, the navigation guards move on.
    if (error) {
      setBusy(false);
      setProblem(errorText(error));
    }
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
