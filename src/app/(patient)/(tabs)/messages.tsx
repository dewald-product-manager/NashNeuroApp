import { router } from 'expo-router';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { Body, Empty, Loaded, Notice, Row } from '@/components/ui';
import { must, useLoad } from '@/lib/data';
import { formatDateTime } from '@/lib/format';
import { supabase } from '@/lib/supabase';

type Thread = {
  id: string; subject: string; status: string; category: string; last_message_at: string;
  messages: { from_practice: boolean; read_by_patient_at: string | null }[];
};

async function loadThreads() {
  return (await must(
    supabase
      .from('message_threads')
      .select('id, subject, status, category, last_message_at, messages(from_practice, read_by_patient_at)')
      .order('last_message_at', { ascending: false }),
  )) as unknown as Thread[];
}

export default function Messages() {
  const { data, loading, error, reload } = useLoad(loadThreads);
  return (
    <Screen title="Messages" onRefresh={reload}>
      <Body muted>
        Write to the practice here instead of on WhatsApp. Messages are kept in your file. The practice replies in
        office hours.
      </Body>
      <Notice tone="warning">Not for emergencies: call 10177 or 112.</Notice>
      <Button label="New message" onPress={() => router.push('/new-message')} />
      <Loaded loading={loading} error={error}>
        {data?.length === 0 ? <Empty>No messages yet.</Empty> : null}
        {data?.map((t) => {
          const unread = t.messages.filter((m) => m.from_practice && !m.read_by_patient_at).length;
          return (
            <Row
              key={t.id}
              icon={t.category === 'clinical' ? 'medical-outline' : 'chatbubble-outline'}
              title={t.subject}
              subtitle={formatDateTime(t.last_message_at)}
              badge={unread ? { text: `${unread} new`, tone: 'attention' } : t.status === 'closed' ? { text: 'Closed' } : undefined}
              onPress={() => router.push({ pathname: '/thread/[id]', params: { id: t.id } })}
            />
          );
        })}
      </Loaded>
    </Screen>
  );
}
