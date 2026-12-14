import { useState } from 'react';
import { router } from 'expo-router';

import { Screen } from '@/components/Screen';
import { Chips, Empty, Loaded, Row } from '@/components/ui';
import { must, useLoad } from '@/lib/data';
import { formatDateTime } from '@/lib/format';
import { supabase } from '@/lib/supabase';

type Thread = {
  id: string; subject: string; category: string; status: string; last_message_at: string;
  patients: { first_names: string | null; surname: string } | null;
  messages: { from_practice: boolean; read_by_staff_at: string | null }[];
};

async function load(status: string) {
  return (await must(
    supabase
      .from('message_threads')
      .select('id, subject, category, status, last_message_at, patients(first_names, surname), messages(from_practice, read_by_staff_at)')
      .eq('status', status)
      .order('last_message_at', { ascending: false })
      .limit(100),
  )) as unknown as Thread[];
}

export default function Inbox() {
  const [status, setStatus] = useState<'open' | 'closed'>('open');
  const { data, loading, error, reload } = useLoad(() => load(status), status);
  return (
    <Screen title="Messages" onRefresh={reload}>
      <Chips label="Show" options={[{ value: 'open', label: 'Open' }, { value: 'closed', label: 'Closed' }]} value={status} onChange={setStatus} />
      <Loaded loading={loading} error={error}>
        {data?.length === 0 ? <Empty>No conversations.</Empty> : null}
        {data?.map((t) => {
          const unread = t.messages.filter((m) => !m.from_practice && !m.read_by_staff_at).length;
          return (
            <Row
              key={t.id}
              icon={t.category === 'clinical' ? 'medical-outline' : 'chatbubble-outline'}
              title={`${[t.patients?.first_names, t.patients?.surname].filter(Boolean).join(' ')}: ${t.subject}`}
              subtitle={`${t.category === 'clinical' ? 'Clinical · ' : ''}${formatDateTime(t.last_message_at)}`}
              badge={unread ? { text: `${unread} new`, tone: 'attention' } : undefined}
              onPress={() => router.push({ pathname: '/staff-thread/[id]', params: { id: t.id } })}
            />
          );
        })}
      </Loaded>
    </Screen>
  );
}
