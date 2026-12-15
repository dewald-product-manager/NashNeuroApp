import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useIsFocused } from 'expo-router';
import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';
import * as WebBrowser from 'expo-web-browser';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { Body, Card, Empty, Heading, Loaded, Notice, Row } from '@/components/ui';
import { errorText, must, useLoad } from '@/lib/data';
import { formatDate, formatRand } from '@/lib/format';
import { supabase } from '@/lib/supabase';

type PaymentRequest = {
  id: string; reference: string; description: string; amount_cents: number; status: string;
  due_at: string | null; paid_at: string | null; created_at: string;
};

const loadPayments = async () =>
  (await must(
    supabase
      .from('payment_requests')
      .select('id, reference, description, amount_cents, status, due_at, paid_at, created_at')
      .order('created_at', { ascending: false }),
  )) as PaymentRequest[];

/** The payment provider's page for one request. The server's own words are kept when it refuses. */
async function startPayment(id: string): Promise<string> {
  const { data, error } = await supabase.functions.invoke('payments-checkout', { body: { payment_request_id: id } });
  if (error instanceof FunctionsFetchError) throw error.context;
  const refusal = error instanceof FunctionsHttpError ? await error.context.json().catch(() => null) : null;
  if (error || !data?.checkout_url) throw new Error(refusal?.error ?? 'The payment could not be started. Please try again later.');
  return data.checkout_url;
}

export default function Payments() {
  const { data, loading, error, reload } = useLoad(loadPayments);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const focused = useIsFocused();
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  // The provider tells the server about a payment a little after the person is done, so look again twice.
  const refresh = useCallback(() => {
    timers.current.forEach(clearTimeout);
    reload();
    timers.current = [5_000, 15_000].map((ms) => setTimeout(reload, ms));
  }, [reload]);

  // Android says the browser is "done" as soon as it opens: coming back to the app is the real sign.
  useEffect(() => {
    if (!focused) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      sub.remove();
      timers.current.forEach(clearTimeout);
    };
  }, [focused, refresh]);

  const open = data?.filter((p) => ['open', 'pending', 'failed'].includes(p.status)) ?? [];
  const done = data?.filter((p) => !open.includes(p)) ?? [];

  async function pay(p: PaymentRequest) {
    setBusyId(p.id);
    setProblem(null);
    try {
      // The server starts the payment; card details are typed on the payment provider's own page.
      await WebBrowser.openBrowserAsync(await startPayment(p.id));
    } catch (e) {
      setProblem(errorText(e));
    } finally {
      setBusyId(null);
      refresh();
    }
  }

  return (
    <Screen underHeader onRefresh={reload}>
      <Body muted>
        Pay the practice securely by card. You pay on the payment provider&apos;s page: the app never sees your card details.
      </Body>
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      <Loaded loading={loading} error={error}>
        <Heading>To pay</Heading>
        {open.length === 0 ? <Empty>Nothing to pay.</Empty> : null}
        {open.map((p) => (
          <Card key={p.id}>
            <Row
              icon="card-outline"
              title={formatRand(p.amount_cents)}
              subtitle={`${p.description} · ${p.reference}`}
              badge={p.status === 'pending' ? { text: 'Checking payment', tone: 'attention' } : p.status === 'failed' ? { text: 'Payment failed', tone: 'bad' } : undefined}
            />
            {p.due_at ? <Body muted>Please pay by {formatDate(p.due_at)}.</Body> : null}
            <Button label={p.status === 'pending' ? 'Continue paying' : 'Pay now'} onPress={() => pay(p)} busy={busyId === p.id} />
          </Card>
        ))}
        <Heading>Paid and closed</Heading>
        {done.length === 0 ? <Empty>Nothing yet.</Empty> : null}
        {done.map((p) => (
          <Row
            key={p.id}
            title={formatRand(p.amount_cents)}
            subtitle={`${p.description} · ${p.paid_at ? `paid ${formatDate(p.paid_at)}` : formatDate(p.created_at)}`}
            badge={p.status === 'paid' ? { text: 'Paid', tone: 'good' } : { text: 'Cancelled' }}
          />
        ))}
      </Loaded>
    </Screen>
  );
}
