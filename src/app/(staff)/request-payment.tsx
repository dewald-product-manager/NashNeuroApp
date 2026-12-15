import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';

import { Button } from '@/components/Button';
import { ConfirmButton } from '@/components/ConfirmButton';
import { DateField, TextField } from '@/components/inputs';
import { Screen } from '@/components/Screen';
import { Body, Heading, Loaded, Notice } from '@/components/ui';
import { errorText, must, useLoad } from '@/lib/data';
import { formatRand, typedToIso } from '@/lib/format';
import { fullName, type PatientFile } from '@/lib/patient';
import { supabase } from '@/lib/supabase';

export default function RequestPayment() {
  const { patient } = useLocalSearchParams<{ patient: string }>();
  const { data: name, loading, error } = useLoad(async () =>
    fullName((await must(supabase.from('patients').select('title, first_names, surname').eq('id', patient).single())) as PatientFile),
  );
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [due, setDue] = useState('');
  const [tried, setTried] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const rands = Number(amount.replace(/\s/g, '').replace(',', '.'));
  const cents = Math.round(rands * 100);
  const dueIso = due.trim() ? typedToIso(due) : null;
  const wrong = !description.trim()
    ? 'Say what the payment is for.'
    : !Number.isFinite(rands) || rands < 1 || rands > 100000
      ? 'Enter an amount in rand, between R 1 and R 100 000.'
      : due.trim() && !dueIso
        ? 'Write the date as DD / MM / YYYY.'
        : null;

  async function send() {
    setProblem(null);
    const failed = await must(supabase.from('payment_requests').insert({
      patient_id: patient, description: description.trim(), amount_cents: cents,
      due_at: dueIso ? new Date(`${dueIso}T17:00:00+02:00`).toISOString() : null,
    })).then(() => null, errorText);
    if (failed) return setProblem(failed);
    router.back();
  }

  return (
    <Screen underHeader>
      <Loaded loading={loading} error={error}>
        <Heading>{`Request a payment from ${name}`}</Heading>
        <Body muted>
          The patient sees this in the app and pays by card on the payment provider&apos;s page. Keep the description
          non-clinical, for example &quot;Consultation 12 March&quot;: it may show on their statement.
        </Body>
        <TextField id="desc" label="What it is for" value={description} onChangeText={setDescription} maxLength={200} required />
        <TextField id="amount" label="Amount (rand)" placeholder="950.00" keyboardType="decimal-pad" value={amount} onChangeText={setAmount} required />
        <DateField id="due" label="Pay by (optional)" value={due} onChangeText={setDue} />
        {wrong ? (tried ? <Notice tone="error">{wrong}</Notice> : null) : problem ? <Notice tone="error">{problem}</Notice> : null}
        {wrong ? (
          <Button label="Send the payment request" onPress={() => setTried(true)} />
        ) : (
          <ConfirmButton label="Send the payment request" variant="primary" question={`Ask ${name} for ${formatRand(cents)}?`} confirmLabel="Yes, send it" onConfirm={send} />
        )}
      </Loaded>
    </Screen>
  );
}
