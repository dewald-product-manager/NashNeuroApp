import { useState } from 'react';

import { Button } from '@/components/Button';
import { Checkbox, TextField } from '@/components/inputs';
import { Screen } from '@/components/Screen';
import { Body, Chips, Empty, Heading, Loaded, Notice, Row } from '@/components/ui';
import { errorText, must, useLoad } from '@/lib/data';
import { formatDate, formatDateTime } from '@/lib/format';
import { loadMyFile } from '@/lib/patient';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';

const PRIVACY_VERSION = '2026-12';
type Consent = { kind: string; granted: boolean; created_at: string };
type DataRequest = { id: string; kind: string; status: string; created_at: string; due_at: string; response: string | null };
type Access = { at: string; action: string; table_name: string };

const REQUEST_KINDS = [
  { value: 'access', label: 'A copy of my file' },
  { value: 'correction', label: 'Correct something' },
  { value: 'objection', label: 'Object to a use of my data' },
  { value: 'deletion', label: 'Delete my data' },
] as const;
type RequestKind = (typeof REQUEST_KINDS)[number]['value'];

async function loadPrivacy(userId: string) {
  const [consents, requests, access, mine] = await Promise.all([
    must(supabase.from('consents').select('kind, granted, created_at').order('created_at', { ascending: false })),
    must(supabase.from('data_requests').select('id, kind, status, created_at, due_at, response').order('created_at', { ascending: false })),
    must(supabase.from('audit_log').select('at, action, table_name').order('at', { ascending: false }).limit(40)),
    loadMyFile(userId),
  ]);
  const latest = new Map<string, Consent>();
  for (const c of consents as Consent[]) if (!latest.has(c.kind)) latest.set(c.kind, c);
  return { latest, requests: requests as DataRequest[], access: access as Access[], patientId: mine.file?.id ?? null };
}

const WHAT: Record<string, string> = {
  patients: 'your details', form_submissions: 'a form', documents: 'a document', messages: 'a message',
  sick_notes: 'a sick note', prescriptions: 'a prescription', appointments: 'a booking', payment_requests: 'a payment',
};

/** POPIA in practice: what the person agreed to, their requests, and who opened their file (s23). */
export default function Privacy() {
  const { session } = useAuth();
  const userId = session?.user.id ?? '';
  const { data, loading, error, reload } = useLoad(() => loadPrivacy(userId), userId);
  const [kind, setKind] = useState<RequestKind | null>(null);
  const [details, setDetails] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function setConsent(consentKind: string, granted: boolean) {
    const { error: e } = await supabase.from('consents').insert({ kind: consentKind, version: PRIVACY_VERSION, granted });
    if (e) setProblem(errorText(e));
    reload();
  }

  async function sendRequest() {
    if (!kind) return;
    setBusy(true);
    const { error: e } = await supabase.from('data_requests').insert({ kind, details: details.trim() || null, patient_id: data?.patientId ?? null });
    setBusy(false);
    if (e) return setProblem(errorText(e));
    setKind(null);
    setDetails('');
    reload();
  }

  return (
    <Screen underHeader onRefresh={reload}>
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      <Loaded loading={loading} error={error}>
        <Heading>What you agreed to</Heading>
        <Body muted>
          The practice uses your information to care for you and to run your account, under the Protection of Personal
          Information Act. Your file is kept for at least six years after your last visit, as the HPCSA requires.
        </Body>
        <Checkbox
          label="I have read the privacy notice"
          checked={data?.latest.get('privacy_notice')?.granted === true}
          onChange={(v) => setConsent('privacy_notice', v)}
        />
        <Checkbox
          label="Send me practice news (optional)"
          checked={data?.latest.get('practice_news')?.granted === true}
          onChange={(v) => setConsent('practice_news', v)}
        />

        <Heading>Ask the practice</Heading>
        <Chips label="What would you like?" options={[...REQUEST_KINDS]} value={kind} onChange={setKind} />
        {kind === 'deletion' ? (
          <Body muted>
            The law makes the practice keep medical records for years, so it may not be able to delete everything. It
            will tell you what it can delete and why it must keep the rest.
          </Body>
        ) : null}
        {kind ? (
          <>
            <TextField id="details" label="Details (optional)" value={details} onChangeText={setDetails} multiline maxLength={2000} />
            <Button label="Send request" onPress={sendRequest} busy={busy} />
          </>
        ) : null}
        {data?.requests.map((r) => (
          <Row
            key={r.id}
            title={REQUEST_KINDS.find((k) => k.value === r.kind)?.label ?? r.kind}
            subtitle={r.response ?? `Asked ${formatDate(r.created_at)} · answer due by ${formatDate(r.due_at)}`}
            badge={r.status === 'done' ? { text: 'Done', tone: 'good' } : r.status === 'refused' ? { text: 'Refused', tone: 'bad' } : { text: 'Open' }}
          />
        ))}

        <Heading>Who opened or changed your file</Heading>
        {data?.access.length === 0 ? <Empty>Nothing recorded yet.</Empty> : null}
        {data?.access.map((a, i) => (
          <Row
            key={`${a.at}-${i}`}
            title={a.action === 'view' ? `The practice opened ${a.table_name}` : `${a.action === 'insert' ? 'Added' : 'Changed'}: ${WHAT[a.table_name] ?? a.table_name}`}
            subtitle={formatDateTime(a.at)}
          />
        ))}
      </Loaded>
    </Screen>
  );
}
