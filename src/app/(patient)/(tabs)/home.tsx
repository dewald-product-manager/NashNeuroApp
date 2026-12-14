import { router, type Href } from 'expo-router';
import { View } from 'react-native';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { ActionGrid, Body, Card, Heading, Loaded, Notice, Row } from '@/components/ui';
import { must, useLoad } from '@/lib/data';
import { formatDateTime } from '@/lib/format';
import { loadMyFile } from '@/lib/patient';
import { syncReminderNotifications, type Reminder } from '@/lib/reminders';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import { spacing } from '@/theme';

type NextAppointment = { id: string; starts_at: string; status: string; appointment_types: { name: string } | null };

async function loadHome(userId: string) {
  const { file, request } = await loadMyFile(userId);
  if (!file) return { file, request, reminders: [], next: null, counts: { forms: 0, payments: 0, unread: 0 } };
  const [reminders, next, forms, payments, unread] = await Promise.all([
    must(supabase.from('reminders').select('id, kind, title, body, due_at, link').is('dismissed_at', null).order('due_at')),
    must(
      supabase
        .from('appointments')
        .select('id, starts_at, status, appointment_types(name)')
        .in('status', ['requested', 'confirmed'])
        .gte('starts_at', new Date().toISOString())
        .order('starts_at')
        .limit(1),
    ),
    supabase.from('form_assignments').select('id', { count: 'exact', head: true }).eq('status', 'open'),
    supabase.from('payment_requests').select('id', { count: 'exact', head: true }).in('status', ['open', 'failed']),
    supabase
      .from('messages')
      .select('id', { count: 'exact', head: true })
      .eq('from_practice', true)
      .is('read_by_patient_at', null),
  ]);
  const list = reminders as Reminder[];
  void syncReminderNotifications(list, list.some((r) => new Date(r.due_at).getTime() > Date.now()));
  return {
    file,
    request,
    reminders: list.filter((r) => new Date(r.due_at).getTime() <= Date.now() + 7 * 24 * 3600 * 1000),
    next: ((next as unknown as NextAppointment[])[0] ?? null),
    counts: { forms: forms.count ?? 0, payments: payments.count ?? 0, unread: unread.count ?? 0 },
  };
}

export default function Home() {
  const { session, profile } = useAuth();
  const userId = session?.user.id ?? '';
  const { data, loading, error, reload } = useLoad(() => loadHome(userId), userId);
  const firstName = data?.file?.first_names?.split(' ')[0] ?? profile?.full_name?.split(' ')[0];

  async function dismiss(id: string) {
    await supabase.rpc('dismiss_reminder', { p_id: id });
    reload();
  }

  return (
    <Screen title={firstName ? `Hello, ${firstName}` : 'Hello'} onRefresh={reload}>
      <Loaded loading={loading} error={error}>
        {data && !data.file ? (
          <Card tone="highlight">
            <Heading>Link your account to your patient file</Heading>
            {data.request?.status === 'pending' ? (
              <Body>
                Thank you. The practice is checking your details and will link your account soon. You can
                already fill in forms and send documents: they will join your file once it is linked.
              </Body>
            ) : (
              <>
                <Body>
                  So that you see only your own records, the practice checks who you are before linking
                  this account to your file. It takes a minute to ask.
                </Body>
                {data.request?.status === 'rejected' ? (
                  <Notice tone="warning">
                    The practice could not match your last request{data.request.note ? `: ${data.request.note}` : '.'} Please check
                    your details and ask again, or phone the practice.
                  </Notice>
                ) : null}
                <Button label="Ask to link my account" onPress={() => router.push('/link')} />
              </>
            )}
          </Card>
        ) : null}

        {data?.reminders.map((r) => (
          <Card key={r.id}>
            <Heading>{r.title}</Heading>
            {r.body ? <Body>{r.body}</Body> : null}
            <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
              {r.link ? <Button label="Open" compact onPress={() => router.push(r.link as Href)} /> : null}
              <Button label="Dismiss" variant="secondary" compact onPress={() => dismiss(r.id)} />
            </View>
          </Card>
        ))}

        {data?.next ? (
          <Row
            icon="calendar-outline"
            title={data.next.appointment_types?.name ?? 'Appointment'}
            subtitle={formatDateTime(data.next.starts_at)}
            badge={data.next.status === 'confirmed' ? { text: 'Confirmed', tone: 'good' } : { text: 'Waiting for the practice', tone: 'attention' }}
            onPress={() => router.push('/appointments')}
          />
        ) : null}

        <ActionGrid
          actions={[
            { label: 'Fill in a form', icon: 'create-outline', onPress: () => router.push('/forms'), count: data?.counts.forms },
            { label: 'Book an appointment', icon: 'calendar-outline', onPress: () => router.push('/book') },
            { label: 'Message the practice', icon: 'chatbubble-ellipses-outline', onPress: () => router.push('/messages'), count: data?.counts.unread },
            { label: 'Send a scan or document', icon: 'cloud-upload-outline', onPress: () => router.push('/upload') },
            { label: 'Pain check-in', icon: 'pulse-outline', onPress: () => router.push('/form/pain-score') },
            { label: 'Payments', icon: 'card-outline', onPress: () => router.push('/payments'), count: data?.counts.payments },
          ]}
        />

        <Notice tone="warning">
          This app is not for emergencies. In an emergency call 10177 or 112, or go to the nearest emergency unit.
        </Notice>
      </Loaded>
    </Screen>
  );
}
