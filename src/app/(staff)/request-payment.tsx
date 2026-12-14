import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';

import { Button } from '@/components/Button';
import { TextField } from '@/components/inputs';
import { Screen } from '@/components/Screen';
import { Body, Notice } from '@/components/ui';
import { errorText } from '@/lib/data';
import { typedToIso } from '@/lib/format';
import { supabase } from '@/lib/supabase';

export default function RequestPayment() {
  const { patient } = useLocalSearchParams<{ patient: string }>();
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [due, setDue] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send() {
    const rands = Number(amount.replace(/\s/g, '').replace(',', '.'));
    if (!description.trim()) return setProblem('Say what the payment is for.');
    if (!Number.isFinite(rands) || rands < 1 || rands > 100000) return setProblem('Enter an amount in rand, between R 1 and R 100 000.');
    const dueIso = due.trim() ? typedToIso(due) : null;
    if (due.trim() && !dueIso) return setProblem('Write the date as DD / MM / YYYY.');
    setBusy(true);
    const { error } = await supabase.from('payment_requests').insert({
      patient_id: patient, description: description.trim(), amount_cents: Math.round(rands * 100),
      due_at: dueIso ? new Date(`${dueIso}T17:00:00+02:00`).toISOString() : null,
    });
    setBusy(false);
    if (error) return setProblem(errorText(error));
    router.back();
  }

  return (
    <Screen underHeader>
      <Body muted>
        The patient sees this in the app and pays by card on the payment provider&apos;s page. Keep the description
        non-clinical, for example &quot;Consultation 12 March&quot;: it may show on their statement.
      </Body>
      <TextField id="desc" label="What it is for" value={description} onChangeText={setDescription} maxLength={200} required />
      <TextField id="amount" label="Amount (rand)" placeholder="950.00" keyboardType="decimal-pad" value={amount} onChangeText={setAmount} required />
      <TextField id="due" label="Pay by (optional)" placeholder="DD / MM / YYYY" keyboardType="number-pad" value={due} onChangeText={setDue} />
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      <Button label="Send the payment request" onPress={send} busy={busy} />
    </Screen>
  );
}
