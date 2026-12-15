import { useState } from 'react';

import { Button } from '@/components/Button';
import { TextField } from '@/components/inputs';
import { Screen } from '@/components/Screen';
import { Body, Notice } from '@/components/ui';
import { backend } from '@/lib/backend';
import { authenticatorErrorText } from '@/lib/data';

/** The way back to the whole app. The server decides: the app holds nothing it could unlock by itself. */
export function Unlock({ onTyped, onBack }: { onTyped: () => void; onBack: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const typed = (set: (v: string) => void) => (v: string) => {
    onTyped();
    set(v);
  };

  async function unlock() {
    setProblem(null);
    if (!email.trim() || !password) return setProblem('Fill in your email and password.');
    setBusy(true);
    // When it works this screen is gone at once: the app goes to the staff side.
    const { error } = await backend.formsMode.unlock(email.trim(), password, code.trim());
    setBusy(false);
    if (!error) return;
    setCode('');
    if (error.code === 'invalid_credentials' || error.code === 'forms_mode_staff_only') setPassword('');
    setProblem(error.code === 'insufficient_aal'
      ? 'This account has no authenticator app yet. Set it up on another device first, or ask a colleague to unlock.'
      : authenticatorErrorText(error));
  }

  return (
    <Screen title="For staff">
      <Body>Sign in to unlock the whole app on this iPad. Anyone who works at the practice can do this with their own account.</Body>
      <TextField id="unlock-email" label="Email" value={email} onChangeText={typed(setEmail)} keyboardType="email-address" autoCapitalize="none" />
      <TextField id="unlock-password" label="Password" value={password} onChangeText={typed(setPassword)} secureTextEntry autoCapitalize="none" />
      <TextField id="unlock-code" label="6-digit code" help="From your authenticator app." value={code} onChangeText={typed(setCode)} keyboardType="number-pad" maxLength={6} />
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      <Button label="Unlock the app" onPress={unlock} busy={busy} />
      <Button label="Back to the forms" variant="secondary" onPress={onBack} disabled={busy} />
    </Screen>
  );
}
