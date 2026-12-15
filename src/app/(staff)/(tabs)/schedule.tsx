import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';

import { Button } from '@/components/Button';
import { ConfirmButton } from '@/components/ConfirmButton';
import { TextField } from '@/components/inputs';
import { Screen } from '@/components/Screen';
import { Body, Card, Empty, Heading, Loaded, Notice, Row } from '@/components/ui';
import { errorText, must, useLoad } from '@/lib/data';
import { addDays, formatDateTime, formatDay, formatTime, todayIso } from '@/lib/format';
import { backend } from '@/lib/backend';
import { spacing } from '@/theme';

type Status = 'requested' | 'confirmed' | 'declined' | 'completed' | 'no_show' | 'cancelled';
type Appointment = {
  id: string; patient_id: string; starts_at: string; status: Status; patient_note: string | null;
  patients: { first_names: string | null; surname: string } | null; appointment_types: { name: string } | null;
};

const SELECT = 'id, patient_id, starts_at, status, patient_note, patients(first_names, surname), appointment_types(name)';

const midnight = (isoDate: string) => new Date(`${isoDate}T00:00:00+02:00`).toISOString();

async function loadDiary(limit: number) {
  const today = midnight(todayIso());
  const rows = () => backend.from('appointments').select(SELECT);
  const [requests, upcoming, open, closed] = await Promise.all([
    must(rows().eq('status', 'requested').order('starts_at')),
    must(rows().eq('status', 'confirmed').gte('starts_at', today).order('starts_at').limit(limit + 1)),
    must(rows().eq('status', 'confirmed').lt('starts_at', today).gte('starts_at', midnight(addDays(todayIso(), -60))).order('starts_at', { ascending: false })),
    // Closed off today, whatever day the visit was: the ones where a wrong tap is still fresh.
    must(rows().in('status', ['completed', 'no_show']).gte('updated_at', today).order('starts_at')),
  ]);
  return {
    requests: requests as unknown as Appointment[],
    upcoming: (upcoming as unknown as Appointment[]).slice(0, limit),
    more: (upcoming as unknown[]).length > limit,
    open: open as unknown as Appointment[],
    closed: closed as unknown as Appointment[],
    now: Date.now(),
  };
}

const who = (a: Appointment) => [a.patients?.first_names, a.patients?.surname].filter(Boolean).join(' ');
const openFile = (a: Appointment) => router.push({ pathname: '/patient/[id]', params: { id: a.patient_id } });
const openMove = (a: Appointment) => router.push({ pathname: '/book-patient', params: { patient: a.patient_id, move: a.id } });

export default function Schedule() {
  const [limit, setLimit] = useState(100);
  const { data, loading, error, reload } = useLoad(() => loadDiary(limit), String(limit));
  const [message, setMessage] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<{ id: string; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function decide(a: Appointment, status: Status) {
    setProblem(null);
    setBusy(a.id);
    // Only an answer to the patient replaces the message they see, so an old one never explains a new decision.
    const answer = status === 'declined' || status === 'cancelled' || a.status === 'requested';
    const failed = await must(
      backend
        .from('appointments')
        .update({ status, ...(answer ? { practice_message: message[a.id]?.trim() || null } : {}) })
        .eq('id', a.id)
        .eq('status', a.status)
        .select('id'),
    ).then((rows) => ((rows as unknown[]).length === 0 ? 'This booking has changed. Check it again in the diary.' : null), errorText);
    setBusy(null);
    if (failed) setProblem({ id: a.id, text: failed });
    else setMessage((prev) => ({ ...prev, [a.id]: '' }));
    reload();
  }

  const problemAt = (a: Appointment) => (problem?.id === a.id ? <Notice tone="error">{problem.text}</Notice> : null);
  const messageField = (a: Appointment) => (
    <TextField id={`msg-${a.id}`} label="Message to the patient (optional)" value={message[a.id] ?? ''}
      onChangeText={(v) => setMessage((prev) => ({ ...prev, [a.id]: v }))} maxLength={500} />
  );
  const closeOff = (a: Appointment) => (
    <View style={styles.buttons}>
      <Button label="Seen" compact disabled={busy === a.id} onPress={() => decide(a, 'completed')} />
      <Button label="Did not come" variant="secondary" compact disabled={busy === a.id} onPress={() => decide(a, 'no_show')} />
    </View>
  );

  // A booking someone else changed may be gone from every list: its message then goes to the top.
  const listed = data ? [...data.requests, ...data.upcoming, ...data.open, ...data.closed] : [];

  return (
    <Screen title="Diary" onRefresh={reload}>
      {problem && !listed.some((a) => a.id === problem.id) ? <Notice tone="error">{problem.text}</Notice> : null}
      <Loaded loading={loading} error={error}>
        <Heading>Booking requests</Heading>
        {data?.requests.length === 0 ? <Empty>No requests waiting.</Empty> : null}
        {data?.requests.map((a) => (
          <Card key={a.id}>
            <Row title={who(a)} subtitle={`${formatDateTime(a.starts_at)} · ${a.appointment_types?.name ?? ''}`} onPress={() => openFile(a)} />
            {a.patient_note ? <Body>{`“${a.patient_note}”`}</Body> : null}
            {messageField(a)}
            <View style={styles.buttons}>
              <Button label="Confirm" compact disabled={busy === a.id} onPress={() => decide(a, 'confirmed')} />
              <Button label="Move" variant="secondary" compact disabled={busy === a.id} onPress={() => openMove(a)} />
              <View style={styles.ask}>
                <ConfirmButton label="Decline" confirmLabel="Decline the request" disabled={busy === a.id}
                  question={`Decline the request from ${who(a)} for ${formatDateTime(a.starts_at)}? ${message[a.id]?.trim() ? 'They will see your message.' : 'You have not written a message to say why.'}`}
                  onConfirm={() => decide(a, 'declined')} />
              </View>
            </View>
            {problemAt(a)}
          </Card>
        ))}

        {data && data.open.length > 0 ? (
          <>
            <Heading>Still to close off</Heading>
            <Body muted>These visits are over. Say what happened.</Body>
            {data.open.map((a) => (
              <View key={a.id} style={styles.booking}>
                <Row title={who(a)} subtitle={`${formatDateTime(a.starts_at)} · ${a.appointment_types?.name ?? ''}`} onPress={() => openFile(a)} />
                {closeOff(a)}
                {problemAt(a)}
              </View>
            ))}
          </>
        ) : null}

        <Heading>Coming up</Heading>
        {data?.upcoming.length === 0 ? <Empty>Nothing booked.</Empty> : null}
        {data?.upcoming.map((a, i, all) => {
          const day = formatDay(a.starts_at);
          const header = i === 0 || formatDay(all[i - 1]!.starts_at) !== day ? <Body>{day}</Body> : null;
          const past = new Date(a.starts_at).getTime() < data.now;
          return (
            <View key={a.id} style={styles.booking}>
              {header}
              <Row title={`${formatTime(a.starts_at)}  ${who(a)}`} subtitle={a.appointment_types?.name} onPress={() => openFile(a)} />
              {past ? closeOff(a) : (
                <View style={styles.buttons}>
                  <Button label="Move" variant="secondary" compact disabled={busy === a.id} onPress={() => openMove(a)} />
                  <View style={styles.ask}>
                    <ConfirmButton label="Cancel booking" confirmLabel="Cancel the booking" disabled={busy === a.id}
                      question={`Cancel the booking for ${who(a)} on ${formatDateTime(a.starts_at)}? The patient sees in the app that it was cancelled.`}
                      onConfirm={() => decide(a, 'cancelled')}>
                      {messageField(a)}
                    </ConfirmButton>
                  </View>
                </View>
              )}
              {problemAt(a)}
            </View>
          );
        })}

        {data?.more ? <Button label="Show later bookings" variant="secondary" onPress={() => setLimit(limit + 100)} /> : null}

        {data && data.closed.length > 0 ? (
          <>
            <Heading>Closed off today</Heading>
            {data.closed.map((a) => (
              <View key={a.id} style={styles.booking}>
                <Row title={who(a)} subtitle={`${formatDateTime(a.starts_at)} · ${a.appointment_types?.name ?? ''}`}
                  badge={a.status === 'completed' ? { text: 'Seen', tone: 'good' } : { text: 'Did not come', tone: 'bad' }} onPress={() => openFile(a)} />
                <View style={styles.buttons}>
                  <Button label="Undo" variant="secondary" compact disabled={busy === a.id} onPress={() => decide(a, 'confirmed')} />
                </View>
                {problemAt(a)}
              </View>
            ))}
          </>
        ) : null}
      </Loaded>
    </Screen>
  );
}

const styles = StyleSheet.create({
  booking: { gap: spacing.xs },
  buttons: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap', alignItems: 'flex-start' },
  // On a phone the question takes its own line; on a tablet it fits beside the other buttons.
  ask: { flexGrow: 1, flexBasis: 240 },
});
