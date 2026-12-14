import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';

import { Button } from '@/components/Button';
import { TextField } from '@/components/inputs';
import { Screen } from '@/components/Screen';
import { Body, Chips, Empty, Heading, Loaded, Notice } from '@/components/ui';
import { errorText, must, useLoad } from '@/lib/data';
import { addDays, formatDay, formatDateTime, formatTime, todayIso } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { spacing } from '@/theme';

type AppointmentType = { id: string; name: string; description: string | null; duration_minutes: number };
type Slot = { starts_at: string; ends_at: string };

const loadTypes = async () =>
  (await must(
    supabase.from('appointment_types').select('id, name, description, duration_minutes').eq('active', true).eq('bookable_online', true).order('position'),
  )) as AppointmentType[];

async function loadSlots(typeId: string | null, from: string) {
  if (!typeId) return [] as Slot[];
  return (await must(supabase.rpc('available_slots', { p_type: typeId, p_from: from, p_days: 7 }))) as Slot[];
}

export default function Book() {
  const types = useLoad(loadTypes);
  const [typeId, setTypeId] = useState<string | null>(null);
  const [week, setWeek] = useState(0);
  const from = addDays(todayIso(), week * 7);
  const slots = useLoad(() => loadSlots(typeId, from), `${typeId}:${from}`);
  const [chosen, setChosen] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [booked, setBooked] = useState<string | null>(null);

  const byDay = new Map<string, Slot[]>();
  for (const s of slots.data ?? []) {
    const day = formatDay(s.starts_at);
    byDay.set(day, [...(byDay.get(day) ?? []), s]);
  }

  async function request() {
    if (!typeId || !chosen) return;
    setBusy(true);
    setProblem(null);
    const { error } = await supabase.rpc('request_appointment', { p_type: typeId, p_starts_at: chosen, p_note: note.trim() || null });
    setBusy(false);
    if (error) {
      setProblem(errorText(error));
      setChosen(null);
      slots.reload();
      return;
    }
    setBooked(chosen);
  }

  if (booked) {
    return (
      <Screen underHeader>
        <Notice tone="success">
          Requested for {formatDateTime(booked)}. The practice will confirm it, and you will get a reminder the day before.
        </Notice>
        <Button label="See my appointments" onPress={() => router.replace('/appointments')} />
      </Screen>
    );
  }

  return (
    <Screen underHeader>
      <Loaded loading={types.loading} error={types.error}>
        <Heading>What kind of visit?</Heading>
        <Chips
          label="Kind of visit"
          options={(types.data ?? []).map((t) => ({ value: t.id, label: `${t.name} (${t.duration_minutes} min)` }))}
          value={typeId}
          onChange={(v) => {
            setTypeId(v);
            setChosen(null);
          }}
        />
        {types.data?.find((t) => t.id === typeId)?.description ? (
          <Body muted>{types.data.find((t) => t.id === typeId)?.description}</Body>
        ) : null}
      </Loaded>

      {typeId ? (
        <>
          <Heading>Choose a time</Heading>
          <View style={styles.weekNav}>
            <Button label="Earlier" variant="secondary" compact disabled={week === 0} onPress={() => setWeek((w) => w - 1)} />
            <Button label="Later" variant="secondary" compact disabled={week >= 8} onPress={() => setWeek((w) => w + 1)} />
          </View>
          <Loaded loading={slots.loading} error={slots.error}>
            {byDay.size === 0 ? <Empty>No free times this week. Try the next week, or message the practice.</Empty> : null}
            {[...byDay.entries()].map(([day, list]) => (
              <View key={day} style={styles.day}>
                <Body>{day}</Body>
                <Chips
                  label={`Times on ${day}`}
                  options={list.map((s) => ({ value: s.starts_at, label: formatTime(s.starts_at) }))}
                  value={chosen}
                  onChange={setChosen}
                />
              </View>
            ))}
          </Loaded>
        </>
      ) : null}

      {chosen ? (
        <>
          <TextField id="note" label="Anything the practice should know? (optional)" value={note} onChangeText={setNote} multiline maxLength={500} />
          <Body muted>The practice confirms every booking. Please do not use this note for urgent problems.</Body>
        </>
      ) : null}
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      <Button label={chosen ? `Request ${formatDateTime(chosen)}` : 'Request this time'} onPress={request} busy={busy} disabled={!chosen} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  weekNav: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  day: { gap: spacing.xs },
});
