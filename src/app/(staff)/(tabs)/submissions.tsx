import { useState } from 'react';
import { router } from 'expo-router';

import { Screen } from '@/components/Screen';
import { Chips, Empty, Loaded, Row } from '@/components/ui';
import { must, useLoad } from '@/lib/data';
import { formatDateTime } from '@/lib/format';
import { supabase } from '@/lib/supabase';

type Item = {
  id: string; reference: string; created_at: string; status: string; score: number | null;
  form_templates: { title: string } | null; patients: { first_names: string | null; surname: string } | null;
};

async function load(status: string) {
  return (await must(
    supabase
      .from('form_submissions')
      .select('id, reference, created_at, status, score, form_templates(title), patients(first_names, surname)')
      .eq('status', status)
      .order('created_at', { ascending: status === 'submitted' })
      .limit(100),
  )) as unknown as Item[];
}

export default function Submissions() {
  const [status, setStatus] = useState<'submitted' | 'reviewed' | 'filed'>('submitted');
  const { data, loading, error, reload } = useLoad(() => load(status), status);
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
        {data?.map((s) => (
          <Row
            key={s.id}
            title={`${s.form_templates?.title ?? 'Form'}: ${s.patients ? [s.patients.first_names, s.patients.surname].filter(Boolean).join(' ') : 'account not linked yet'}`}
            subtitle={`${formatDateTime(s.created_at)} · ${s.reference}${s.score !== null ? ` · score ${s.score}` : ''}`}
            onPress={() => router.push({ pathname: '/submission/[id]', params: { id: s.id } })}
          />
        ))}
      </Loaded>
    </Screen>
  );
}
