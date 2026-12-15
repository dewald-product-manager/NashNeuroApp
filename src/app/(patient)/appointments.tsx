import { useState } from 'react';
import { Alert, Platform } from 'react-native';
import { router } from 'expo-router';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { Body, Card, Empty, Heading, Loaded, Notice, Row } from '@/components/ui';
import { errorText, must, useLoad } from '@/lib/data';
import { formatDateTime } from '@/lib/format';
import { supabase } from '@/lib/supabase';

type Appointment = {
  id: string; reference: string; starts_at: string; status: string; practice_message: string | null;
  appointment_types: { name: string } | null;
};

const STATUS = {
  requested: { text: 'Waiting for the practice', tone: 'attention' },
  confirmed: { text: 'Confirmed', tone: 'good' },
  declined: { text: 'Not possible', tone: 'bad' },
  cancelled: { text: 'Cancelled', tone: 'neutral' },
  completed: { text: 'Done', tone: 'neutral' },
  no_show: { text: 'Missed', tone: 'bad' },
} as const;

async function loadAppointments() {
  const list = (await must(
    supabase
      .from('appointments')
      .select('id, reference, starts_at, status, practice_message, appointment_types(name)')
      .order('starts_at', { ascending: false })
      .limit(50),
  )) as unknown as Appointment[];
  // "Now" is taken when the list loads, so the screen stays the same between loads.
  return { list, now: Date.now() };
}

function confirm(question: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(question));
  return new Promise((resolve) =>
    Alert.alert(question, undefined, [
      { text: 'Keep it', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Cancel booking', style: 'destructive', onPress: () => resolve(true) },
    ]),
  );
}

export default function Appointments() {
  const { data, loading, error, reload } = useLoad(loadAppointments);
  const [problem, setProblem] = useState<string | null>(null);
  const upcoming = data?.list.filter((a) => new Date(a.starts_at).getTime() >= data.now && ['requested', 'confirmed'].includes(a.status)) ?? [];
  const past = data?.list.filter((a) => !upcoming.includes(a)) ?? [];

  async function cancel(a: Appointment) {
    if (!(await confirm(`Cancel your booking on ${formatDateTime(a.starts_at)}?`))) return;
    setProblem(null);
    const { error: cancelError } = await supabase.rpc('cancel_my_appointment', { p_id: a.id });
    if (cancelError) setProblem(errorText(cancelError));
    reload();
  }

  return (
    <Screen underHeader onRefresh={reload}>
      <Button label="Book an appointment" onPress={() => router.push('/book')} />
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      <Loaded loading={loading} error={error}>
        <Heading>Coming up</Heading>
        {upcoming.length === 0 ? <Empty>No bookings coming up.</Empty> : null}
        {upcoming.map((a) => (
          <Card key={a.id}>
            <Row
              icon="calendar-outline"
              title={a.appointment_types?.name ?? 'Appointment'}
              subtitle={`${formatDateTime(a.starts_at)} · ${a.reference}`}
              badge={STATUS[a.status as keyof typeof STATUS]}
            />
            {a.practice_message ? <Body>{a.practice_message}</Body> : null}
            <Button label="Cancel this booking" variant="secondary" onPress={() => cancel(a)} />
          </Card>
        ))}
        <Heading>Earlier</Heading>
        {past.length === 0 ? <Empty>Nothing yet.</Empty> : null}
        {past.map((a) => (
          <Row
            key={a.id}
            title={a.appointment_types?.name ?? 'Appointment'}
            subtitle={[formatDateTime(a.starts_at), a.practice_message].filter(Boolean).join(' · ')}
            badge={STATUS[a.status as keyof typeof STATUS]}
          />
        ))}
      </Loaded>
    </Screen>
  );
}
