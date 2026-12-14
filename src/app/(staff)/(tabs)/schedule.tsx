import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';

import { Button } from '@/components/Button';
import { TextField } from '@/components/inputs';
import { Screen } from '@/components/Screen';
import { Body, Card, Empty, Heading, Loaded, Notice, Row } from '@/components/ui';
import { errorText, must, useLoad } from '@/lib/data';
import { formatDateTime, formatDay, formatTime, todayIso } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { spacing } from '@/theme';

type Appointment = {
  id: string; patient_id: string; starts_at: string; status: string; patient_note: string | null;
  patients: { first_names: string | null; surname: string } | null; appointment_types: { name: string } | null;
};

const SELECT = 'id, patient_id, starts_at, status, patient_note, patients(first_names, surname), appointment_types(name)';

async function loadDiary() {
  const startOfToday = new Date(`${todayIso()}T00:00:00+02:00`).toISOString();
  const [requests, upcoming] = await Promise.all([
    must(supabase.from('appointments').select(SELECT).eq('status', 'requested').order('starts_at')),
    must(supabase.from('appointments').select(SELECT).eq('status', 'confirmed').gte('starts_at', startOfToday).order('starts_at').limit(100)),
  ]);
  return { requests: requests as unknown as Appointment[], upcoming: upcoming as unknown as Appointment[], now: Date.now() };
}

const who = (a: Appointment) => [a.patients?.first_names, a.patients?.surname].filter(Boolean).join(' ');

export default function Schedule() {
  const { data, loading, error, reload } = useLoad(loadDiary);
  const [message, setMessage] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);

  async function decide(a: Appointment, status: 'confirmed' | 'declined' | 'completed' | 'no_show' | 'cancelled') {
    setProblem(null);
    const { error: e } = await supabase
      .from('appointments')
      .update({ status, ...(message[a.id]?.trim() ? { practice_message: message[a.id]!.trim() } : {}) })
      .eq('id', a.id);
    if (e) setProblem(errorText(e));
    reload();
  }

  return (
    <Screen title="Diary" onRefresh={reload}>
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      <Loaded loading={loading} error={error}>
        <Heading>Booking requests</Heading>
        {data?.requests.length === 0 ? <Empty>No requests waiting.</Empty> : null}
        {data?.requests.map((a) => (
          <Card key={a.id}>
            <Row title={who(a)} subtitle={`${formatDateTime(a.starts_at)} · ${a.appointment_types?.name ?? ''}`}
              onPress={() => router.push({ pathname: '/patient/[id]', params: { id: a.patient_id } })} />
            {a.patient_note ? <Body>{`“${a.patient_note}”`}</Body> : null}
            <TextField id={`msg-${a.id}`} label="Message to the patient (optional)" value={message[a.id] ?? ''}
              onChangeText={(v) => setMessage((prev) => ({ ...prev, [a.id]: v }))} maxLength={500} />
            <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
              <Button label="Confirm" compact onPress={() => decide(a, 'confirmed')} />
              <Button label="Decline" variant="secondary" compact onPress={() => decide(a, 'declined')} />
            </View>
          </Card>
        ))}

        <Heading>Coming up</Heading>
        {data?.upcoming.length === 0 ? <Empty>Nothing booked.</Empty> : null}
        {data?.upcoming.map((a, i, all) => {
          const day = formatDay(a.starts_at);
          const header = i === 0 || formatDay(all[i - 1]!.starts_at) !== day ? <Body>{day}</Body> : null;
          const past = new Date(a.starts_at).getTime() < data.now;
          return (
            <View key={a.id} style={{ gap: spacing.xs }}>
              {header}
              <Row title={`${formatTime(a.starts_at)}  ${who(a)}`} subtitle={a.appointment_types?.name}
                onPress={() => router.push({ pathname: '/patient/[id]', params: { id: a.patient_id } })} />
              {past ? (
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  <Button label="Seen" compact onPress={() => decide(a, 'completed')} />
                  <Button label="Did not come" variant="secondary" compact onPress={() => decide(a, 'no_show')} />
                </View>
              ) : (
                <Button label="Cancel" variant="secondary" compact onPress={() => decide(a, 'cancelled')} />
              )}
            </View>
          );
        })}
      </Loaded>
    </Screen>
  );
}
