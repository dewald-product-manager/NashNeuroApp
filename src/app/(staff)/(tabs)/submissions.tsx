import { useState } from 'react';
import { router } from 'expo-router';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { Chips, Empty, Loaded, Row } from '@/components/ui';
import { must, useLoad } from '@/lib/data';
import { formatDateTime } from '@/lib/format';
import { backend } from '@/lib/backend';

type Item = {
  id: string; reference: string; created_at: string; status: string; score: number | null;
  given_first_names: string | null; given_surname: string | null;
  form_templates: { title: string } | null; patients: { first_names: string | null; surname: string } | null;
};

async function load(status: string, limit: number) {
  return (await must(
    backend
      .from('form_submissions')
      .select('id, reference, created_at, status, score, given_first_names, given_surname, form_templates(title), patients(first_names, surname)')
      .eq('status', status)
      .order('created_at', { ascending: status === 'submitted' })
      // One more than shown, to know whether there are more.
      .limit(limit + 1),
  )) as unknown as Item[];
}

/** Whose file it is in, or the name that was typed on the practice's iPad. */
function whose(s: Item): string {
  if (s.patients) return [s.patients.first_names, s.patients.surname].filter(Boolean).join(' ');
  return s.given_surname ? `${s.given_first_names} ${s.given_surname}` : 'account not linked yet';
}

export default function Submissions() {
  const [status, setStatus] = useState<'submitted' | 'reviewed' | 'filed'>('submitted');
  const [limit, setLimit] = useState(100);
  const { data, loading, error, reload } = useLoad(() => load(status, limit), `${status}:${limit}`);
  return (
    <Screen title="Forms" onRefresh={reload}>
      <Chips
        label="Show"
        options={[{ value: 'submitted', label: 'New' }, { value: 'reviewed', label: 'Reviewed' }, { value: 'filed', label: 'Filed in GoodX' }]}
        value={status}
        onChange={setStatus}
      />
      <Loaded loading={loading} error={error}>
        {data?.length === 0 ? <Empty>Nothing here.</Empty> : null}
        {data?.slice(0, limit).map((s) => (
          <Row
            key={s.id}
            title={`${s.form_templates?.title ?? 'Form'}: ${whose(s)}`}
            subtitle={`${formatDateTime(s.created_at)} · ${s.reference}${s.score !== null ? ` · score ${s.score}` : ''}`}
            badge={s.given_surname && !s.patients ? { text: 'No file yet', tone: 'attention' } : undefined}
            onPress={() => router.push({ pathname: '/submission/[id]', params: { id: s.id } })}
          />
        ))}
        {data && data.length > limit ? <Button label="Show more" variant="secondary" onPress={() => setLimit(limit + 100)} /> : null}
      </Loaded>
    </Screen>
  );
}
