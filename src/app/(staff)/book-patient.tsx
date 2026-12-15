import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { Button } from '@/components/Button';
import { DateField } from '@/components/inputs';
import { Screen } from '@/components/Screen';
import { TimeField, typedToTime } from '@/components/staff/TimeField';
import { Body, Chips, Empty, Heading, Loaded, Notice } from '@/components/ui';
import { errorText, must, useLoad } from '@/lib/data';
import { addDays, formatDateTime, formatDay, formatTime, isoToTyped, todayIso, typedToIso } from '@/lib/format';
import { fullName, type PatientFile } from '@/lib/patient';
import { supabase } from '@/lib/supabase';
import { spacing } from '@/theme';

type AppointmentType = { id: string; name: string; duration_minutes: number };
type Slot = { starts_at: string; ends_at: string };
type Booking = { id: string; status: string; starts_at: string; appointment_types: AppointmentType };

const CHANGED = 'This booking has changed. Go back to the diary and look again.';

async function load(patient: string, move: string | undefined) {
  const [person, types, booking] = await Promise.all([
    must(supabase.from('patients').select('title, first_names, surname').eq('id', patient).single()),
    must(supabase.from('appointment_types').select('id, name, duration_minutes').eq('active', true).order('position')),
    move
      ? must(supabase.from('appointments').select('id, status, starts_at, appointment_types(id, name, duration_minutes)')
          .eq('id', move).eq('patient_id', patient).in('status', ['requested', 'confirmed']).maybeSingle())
      : null,
  ]);
  if (move && !booking) throw new Error(CHANGED);
  return {
    name: fullName(person as PatientFile),
    types: types as AppointmentType[],
    booking: booking as unknown as Booking | null,
  };
}

async function loadSlots(typeId: string | null, from: string) {
  if (!typeId) return [] as Slot[];
  return (await must(supabase.rpc('available_slots', { p_type: typeId, p_from: from, p_days: 7 }))) as Slot[];
}

/** Staff book a patient, or move a booking (with move=<appointment id>). */
export default function BookPatient() {
  const { patient, move } = useLocalSearchParams<{ patient: string; move?: string }>();
  const { data, loading, error } = useLoad(() => load(patient, move), `${patient}:${move}`);
  const booking = data?.booking ?? null;
  const [opened] = useState(() => new Date().toISOString());
  const [today] = useState(todayIso);

  const [typeId, setTypeId] = useState<string | null>(null);
  const type = booking?.appointment_types ?? data?.types.find((t) => t.id === typeId) ?? null;
  const [how, setHow] = useState<'free' | 'other'>('free');
  const [week, setWeek] = useState(0);
  const from = addDays(today, week * 7);
  const slots = useLoad(() => loadSlots(type?.id ?? null, from), `${type?.id}:${from}`);
  const [chosen, setChosen] = useState<Slot | null>(null);
  const [date, setDate] = useState(() => isoToTyped(today));
  const [time, setTime] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const byDay = new Map<string, Slot[]>();
  for (const s of slots.data ?? []) {
    const day = formatDay(s.starts_at);
    byDay.set(day, [...(byDay.get(day) ?? []), s]);
  }

  function typedSlot(): Slot | null {
    const day = typedToIso(date);
    const at = typedToTime(time);
    if (!type || !day || !at) return null;
    const start = new Date(`${day}T${at}:00+02:00`);
    return { starts_at: start.toISOString(), ends_at: new Date(start.getTime() + type.duration_minutes * 60_000).toISOString() };
  }
  const slot = how === 'other' ? typedSlot() : chosen;

  async function save() {
    setProblem(null);
    if (!type || !slot) return setProblem(how === 'other' ? 'Write the date as DD / MM / YYYY and the time as HH:MM, for example 14:30.' : 'Choose a time.');
    setBusy(true);
    const times = { starts_at: slot.starts_at, ends_at: slot.ends_at };
    const failed = await must(
      booking
        ? supabase.from('appointments').update(times).eq('id', booking.id).eq('status', booking.status).eq('starts_at', booking.starts_at).select('id')
        : supabase.from('appointments').insert({ patient_id: patient, appointment_type_id: type.id, status: 'confirmed', ...times }).select('id'),
    ).then((rows) => ((rows as unknown[]).length === 0 ? CHANGED : null), errorText);
    setBusy(false);
    if (!failed) return router.back();
    setProblem(failed);
    setChosen(null);
    slots.reload();
  }

  const clear = () => {
    setChosen(null);
    setProblem(null);
  };

  return (
    <Screen underHeader>
      <Loaded loading={loading} error={error}>
        {data ? <Heading>{booking ? `Move the booking for ${data.name}` : `Book ${data.name}`}</Heading> : null}
        {booking ? (
          <Body muted>{`${booking.appointment_types.name}, now ${formatDateTime(booking.starts_at)}. Agree the new time with the patient first.`}</Body>
        ) : (
          <Chips label="Kind of visit" options={(data?.types ?? []).map((t) => ({ value: t.id, label: `${t.name} (${t.duration_minutes} min)` }))}
            value={typeId} onChange={(v) => { setTypeId(v); clear(); }} />
        )}

        {type ? (
          <>
            <Heading>Choose a time</Heading>
            <Chips label="Which times" options={[{ value: 'free', label: 'Free times' }, { value: 'other', label: 'Another time' }]}
              value={how} onChange={(v) => { setHow(v); clear(); }} />
            {how === 'other' ? (
              <>
                <Body muted>For a walk-in, or a time outside consulting hours.</Body>
                <View style={styles.row}>
                  <View style={styles.fill}><DateField id="date" label="Date" value={date} onChangeText={setDate} /></View>
                  <View style={styles.fill}><TimeField id="time" label="Time" value={time} onChangeText={setTime} /></View>
                </View>
                {slot && slot.starts_at < opened ? <Notice tone="warning">This time has already passed.</Notice> : null}
              </>
            ) : (
              <>
                <View style={styles.weekNav}>
                  <Button label="Earlier" variant="secondary" compact disabled={week === 0} onPress={() => { setWeek((w) => w - 1); clear(); }} />
                  <Button label="Later" variant="secondary" compact onPress={() => { setWeek((w) => w + 1); clear(); }} />
                </View>
                <Loaded loading={slots.loading} error={slots.error}>
                  {byDay.size === 0 ? <Empty>{`No free times in the week from ${formatDay(`${from}T12:00:00+02:00`)}. Try later, or type another time.`}</Empty> : null}
                  {[...byDay.entries()].map(([day, list]) => (
                    <View key={day} style={styles.day}>
                      <Body>{day}</Body>
                      <Chips label={`Times on ${day}`} options={list.map((s) => ({ value: s.starts_at, label: formatTime(s.starts_at) }))}
                        value={chosen?.starts_at ?? null} onChange={(v) => setChosen(list.find((s) => s.starts_at === v) ?? null)} />
                    </View>
                  ))}
                </Loaded>
              </>
            )}
            {problem ? <Notice tone="error">{problem}</Notice> : null}
            <Button label={slot ? `${booking ? 'Move to' : 'Book'} ${formatDateTime(slot.starts_at)}` : booking ? 'Move the booking' : 'Book this time'}
              onPress={save} busy={busy} disabled={how === 'free' && !chosen} />
          </>
        ) : null}
      </Loaded>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
  fill: { flex: 1 },
  weekNav: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  day: { gap: spacing.xs },
});
