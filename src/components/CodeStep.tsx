import { useEffect, useState } from 'react';

import { Button } from '@/components/Button';
import { TextField } from '@/components/inputs';
import { Screen } from '@/components/Screen';
import { Body, Notice } from '@/components/ui';
import { CODE_LENGTH, CODE_MINUTES, RESEND_WAIT_SECONDS, codeProblem } from '@/lib/accountRules';
import { errorText } from '@/lib/data';
import { backend, type BackendError } from '@/lib/backend';

type Props = {
  title: string;
  email: string;
  /** 'email' confirms a new account; 'recovery' leads to choosing a new password. */
  kind: 'email' | 'recovery';
  /** Why no new code was sent, when that failed. One from a moment ago may still work. */
  notSent?: BackendError | null;
  onBack: () => void;
};

/**
 * Asks for the code just sent by email. A typed code, not a link: mail scanners
 * open links and use them up, and another app could catch a link meant for this one.
 *
 * The wording is the same whether or not the address has an account. An accepted
 * code signs the person in, and the navigation guards move them on.
 */
export function CodeStep({ title, email, kind, notSent, onBack }: Props) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(notSent ? errorText(notSent) : null);
  const [sentAgain, setSentAgain] = useState(false);
  const [wait, setWait] = useState(notSent && notSent.code !== 'over_email_send_rate_limit' ? 0 : RESEND_WAIT_SECONDS);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function verify() {
    const token = code.replace(/\s/g, '');
    const wrong = codeProblem(token);
    if (wrong) return setProblem(wrong);
    setBusy(true);
    setProblem(null);
    const { error } = await backend.auth.typeCode(token);
    setBusy(false);
    if (error) {
      setCode('');
      setProblem(errorText(error));
    }
  }

  async function sendAgain() {
    setProblem(null);
    setSentAgain(false);
    setWait(RESEND_WAIT_SECONDS);
    const { error } = await backend.auth.sendCodeAgain(email);
    if (error) setProblem(errorText(error));
    else setSentAgain(true);
  }

  return (
    <Screen title={title}>
      <Body>
        {notSent && !sentAgain
          ? `Type the code of ${CODE_LENGTH} digits from the last email we sent to ${email}. Codes work for ${CODE_MINUTES} minutes.`
          : `We sent a code of ${CODE_LENGTH} digits to ${email}. Type it here within ${CODE_MINUTES} minutes.`}
      </Body>
      <TextField
        id="email-code"
        label={`${CODE_LENGTH}-digit code`}
        value={code}
        onChangeText={setCode}
        keyboardType="number-pad"
        autoComplete="one-time-code"
        // Room for a space, in case the code is pasted with one.
        maxLength={CODE_LENGTH + 2}
      />
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      {sentAgain ? <Notice tone="success">A new code is on its way. Older codes no longer work.</Notice> : null}
      <Button label="Continue" onPress={verify} busy={busy} />
      <Body muted>
        {kind === 'recovery'
          ? 'No email? Look in your spam folder and check the address above. A code is only sent if that address has an account.'
          : 'No email? Look in your spam folder and check the address above. If you already have an account, the email says so instead of giving a code.'}
      </Body>
      <Button
        label={wait > 0 ? `Send a new code in ${wait} s` : 'Send a new code'}
        variant="secondary"
        onPress={sendAgain}
        disabled={wait > 0}
      />
      <Button label="Go back" variant="secondary" onPress={onBack} />
    </Screen>
  );
}
