import { useState } from 'react';
import { router } from 'expo-router';

import { Button } from '@/components/Button';
import { ConfirmButton } from '@/components/ConfirmButton';
import { TextField } from '@/components/inputs';
import { Screen } from '@/components/Screen';
import { Body, Card, Empty, Heading, Loaded, Notice, Row } from '@/components/ui';
import { errorText, must, useLoad } from '@/lib/data';
import { formatDate } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';

type DataRequest = {
  id: string; user_id: string; patient_id: string | null; kind: string; details: string | null; status: 'open' | 'in_progress';
  due_at: string; created_at: string; response: string | null;
};
type Listed = DataRequest & { name: string; overdue: boolean };

const KINDS: Record<string, string> = {
  access: 'Wants a copy of their file',
  correction: 'Wants something corrected',
  objection: 'Objects to a use of their data',
  deletion: 'Wants their data deleted',
};

async function load(): Promise<Listed[]> {
  const requests = (await must(
    supabase
      .from('data_requests')
      .select('id, user_id, patient_id, kind, details, status, due_at, created_at, response')
      .in('status', ['open', 'in_progress'])
      .order('due_at'),
  )) as DataRequest[];
  // The table's only foreign key to profiles is handled_by, so the names need their own query.
  const people = requests.length
    ? ((await must(supabase.from('profiles').select('id, full_name').in('id', requests.map((r) => r.user_id)))) as { id: string; full_name: string | null }[])
    : [];
  const now = Date.now();
  return requests.map((r) => ({
    ...r,
    name: people.find((p) => p.id === r.user_id)?.full_name || 'Name not given',
    overdue: Date.parse(r.due_at) < now,
  }));
}

function Request({ request: r, onChanged }: { request: Listed; onChanged: () => void }) {
  const { session } = useAuth();
  const [reply, setReply] = useState(r.response ?? '');
  const [problem, setProblem] = useState<string | null>(null);

  async function set(status: 'in_progress' | 'done' | 'refused') {
    setProblem(null);
    const { data, error } = await supabase
      .from('data_requests')
      .update({
        status,
        response: reply.trim() || null,
        handled_by: session?.user.id,
        resolved_at: status === 'in_progress' ? null : new Date().toISOString(),
      })
      .eq('id', r.id)
      .eq('status', r.status)
      .select('id');
    if (error) return setProblem(errorText(error));
    if (!data.length) setProblem('This has changed. A colleague may have answered it already.');
    onChanged();
  }

  return (
    <Card>
      <Heading>{r.name}</Heading>
      <Row
        title={KINDS[r.kind] ?? r.kind}
        subtitle={`Asked ${formatDate(r.created_at)} · answer by ${formatDate(r.due_at)}`}
        badge={r.overdue ? { text: 'Overdue', tone: 'bad' } : r.status === 'in_progress' ? { text: 'In progress' } : { text: 'New', tone: 'attention' }}
      />
      <Body muted={!r.details}>{r.details ?? 'No details given.'}</Body>
      {r.patient_id ? (
        <Button label="Open the patient file" variant="secondary" onPress={() => router.push({ pathname: '/patient/[id]', params: { id: r.patient_id! } })} />
      ) : null}
      <TextField id={`reply-${r.id}`} label="Reply" help="The person sees this in the app. Needed before you choose Done or Refused." value={reply} onChangeText={setReply} multiline maxLength={2000} />
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      <Button label={r.status === 'open' ? 'In progress' : 'Save the reply, still in progress'} variant="secondary" onPress={() => set('in_progress')} />
      <ConfirmButton label="Done" variant="primary" question={`Send this reply to ${r.name} and close the request as done?`} confirmLabel="Yes, it is done"
        disabled={!reply.trim()} confirmDisabled={!reply.trim()} onConfirm={() => set('done')} />
      <ConfirmButton label="Refused" variant="danger" question={`Refuse this request from ${r.name}? The reply must give the reason.`} confirmLabel="Yes, refuse it"
        disabled={!reply.trim()} confirmDisabled={!reply.trim()} onConfirm={() => set('refused')} />
    </Card>
  );
}

/** POPIA requests: each one must be answered within 30 days, so the most urgent comes first. */
export default function DataRequests() {
  const { data, loading, error, reload } = useLoad(load);
  return (
    <Screen underHeader onRefresh={reload}>
      <Body muted>The law gives people a say over their information (POPIA). Answer every request by its date.</Body>
      <Loaded loading={loading} error={error}>
        {data?.length === 0 ? <Empty>No requests waiting.</Empty> : null}
        {data?.map((r) => <Request key={r.id} request={r} onChanged={reload} />)}
      </Loaded>
    </Screen>
  );
}
