import { useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/Button';
import { Checkbox, TextField } from '@/components/inputs';
import { Screen } from '@/components/Screen';
import { Body, Card, Chips, Heading, Loaded, Notice, Row } from '@/components/ui';
import { checkField, tidyField } from '@/forms/field-rules';
import { errorText, must, useLoad } from '@/lib/data';
import { formatDateTime, typedToIso } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { useAuth, type Role } from '@/providers/AuthProvider';
import { spacing } from '@/theme';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

type Hours = { id: string; weekday: number; start_time: string; end_time: string; active: boolean };
type Block = { id: string; starts_at: string; ends_at: string; reason: string | null };
type Practitioner = { id: string; profile_id: string | null; full_name: string; initials: string; surname: string; qualifications: string; hpcsa_number: string; practice_number: string | null; active: boolean };
type Practice = { name: string; practice_number: string | null; address: string | null; phone: string | null; email: string | null };
type AppSettings = { require_staff_mfa: boolean; sick_note_signing: 'handwritten' | 'electronic'; aes_provider: string | null; min_app_version: string; download_url: string | null };
type Person = { id: string; full_name: string | null; role: Role };

async function load() {
  const [hours, blocks, practitioners, practice, settings, people] = await Promise.all([
    must(supabase.from('availability').select('id, weekday, start_time, end_time, active').order('weekday').order('start_time')),
    must(supabase.from('availability_blocks').select('id, starts_at, ends_at, reason').gte('ends_at', new Date().toISOString()).order('starts_at')),
    must(supabase.from('practitioners').select('*').order('full_name')),
    must(supabase.from('practice').select('name, practice_number, address, phone, email').single()),
    must(supabase.from('app_settings').select('require_staff_mfa, sick_note_signing, aes_provider, min_app_version, download_url').single()),
    must(supabase.from('profiles').select('id, full_name, role').neq('role', 'patient').order('full_name')),
  ]);
  return {
    hours: hours as Hours[], blocks: blocks as Block[], practitioners: practitioners as Practitioner[],
    practice: practice as Practice, settings: settings as AppSettings, staff: people as Person[],
  };
}

const hhmm = (t: string) => t.slice(0, 5);

function HoursEditor({ hours, onChange, onProblem }: { hours: Hours[]; onChange: () => void; onProblem: (p: string) => void }) {
  const [day, setDay] = useState('1');
  const [start, setStart] = useState('08:00');
  const [end, setEnd] = useState('13:00');
  async function add() {
    if (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end) || end <= start) return onProblem('Times are HH:MM, and the end must be after the start.');
    const { error } = await supabase.from('availability').insert({ weekday: Number(day), start_time: start, end_time: end });
    if (error) return onProblem(errorText(error));
    onChange();
  }
  async function toggle(h: Hours) {
    const { error } = await supabase.from('availability').update({ active: !h.active }).eq('id', h.id);
    if (error) return onProblem(errorText(error));
    onChange();
  }
  return (
    <Card>
      <Heading>Consulting hours</Heading>
      <Body muted>Patients can ask for times inside these hours. Bookings stay requests until reception confirms them.</Body>
      {hours.map((h) => (
        <Row key={h.id} title={`${DAYS[h.weekday]} ${hhmm(h.start_time)}–${hhmm(h.end_time)}`} badge={h.active ? { text: 'On', tone: 'good' } : { text: 'Off' }} onPress={() => toggle(h)} />
      ))}
      <Chips label="Day" options={DAYS.map((d, i) => ({ value: String(i), label: d.slice(0, 3) }))} value={day} onChange={setDay} />
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}><TextField id="hs" label="From" value={start} onChangeText={setStart} placeholder="08:00" /></View>
        <View style={{ flex: 1 }}><TextField id="he" label="To" value={end} onChangeText={setEnd} placeholder="13:00" /></View>
      </View>
      <Button label="Add these hours" variant="secondary" onPress={add} />
    </Card>
  );
}

function ClosedDays({ blocks, onChange, onProblem }: { blocks: Block[]; onChange: () => void; onProblem: (p: string) => void }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [reason, setReason] = useState('');
  async function add() {
    const a = typedToIso(from);
    const b = typedToIso(to || from);
    if (!a || !b || b < a) return onProblem('Enter the first and last closed day as DD / MM / YYYY.');
    const end = new Date(`${b}T00:00:00+02:00`);
    end.setUTCDate(end.getUTCDate() + 1);
    const { error } = await supabase.from('availability_blocks').insert({
      starts_at: new Date(`${a}T00:00:00+02:00`).toISOString(), ends_at: end.toISOString(), reason: reason.trim() || null,
    });
    if (error) return onProblem(errorText(error));
    setFrom('');
    setTo('');
    setReason('');
    onChange();
  }
  async function remove(id: string) {
    const { error } = await supabase.from('availability_blocks').delete().eq('id', id);
    if (error) return onProblem(errorText(error));
    onChange();
  }
  return (
    <Card>
      <Heading>Closed days</Heading>
      <Body muted>Theatre days, leave and public holidays. Tap one to remove it.</Body>
      {blocks.map((b) => (
        <Row key={b.id} title={`${formatDateTime(b.starts_at)} to ${formatDateTime(b.ends_at)}`} subtitle={b.reason ?? undefined} onPress={() => remove(b.id)} />
      ))}
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}><TextField id="bf" label="First day" placeholder="DD / MM / YYYY" value={from} onChangeText={setFrom} keyboardType="number-pad" /></View>
        <View style={{ flex: 1 }}><TextField id="bt" label="Last day" placeholder="DD / MM / YYYY" value={to} onChangeText={setTo} keyboardType="number-pad" /></View>
      </View>
      <TextField id="br" label="Reason (staff only)" value={reason} onChangeText={setReason} maxLength={200} />
      <Button label="Close these days" variant="secondary" onPress={add} />
    </Card>
  );
}

function PractitionerEditor({ existing, doctors, onSaved, onProblem }: { existing: Practitioner | null; doctors: Person[]; onSaved: () => void; onProblem: (p: string) => void }) {
  const [v, setV] = useState({
    full_name: existing?.full_name ?? '', initials: existing?.initials ?? '', surname: existing?.surname ?? '',
    qualifications: existing?.qualifications ?? '', hpcsa_number: existing?.hpcsa_number ?? '', practice_number: existing?.practice_number ?? '',
  });
  const [profile, setProfile] = useState<string | null>(existing?.profile_id ?? null);
  const set = (k: keyof typeof v) => (value: string) => setV((prev) => ({ ...prev, [k]: value }));
  async function save() {
    if (Object.entries(v).some(([k, val]) => k !== 'practice_number' && !val.trim())) return onProblem('Every detail except the practice number is needed for sick notes and prescriptions.');
    const hpcsa = checkField('hpcsa', v.hpcsa_number);
    if (hpcsa) return onProblem(hpcsa);
    const practice = v.practice_number.trim() ? checkField('practiceNumber', v.practice_number) : '';
    if (practice) return onProblem(practice);
    const row = {
      ...v, profile_id: profile, hpcsa_number: tidyField('hpcsa', v.hpcsa_number),
      practice_number: v.practice_number.trim() ? tidyField('practiceNumber', v.practice_number) : null,
      initials: v.initials.trim().toUpperCase(),
    };
    const { error } = existing
      ? await supabase.from('practitioners').update(row).eq('id', existing.id)
      : await supabase.from('practitioners').insert(row);
    if (error) return onProblem(errorText(error));
    onSaved();
  }
  return (
    <View style={{ gap: spacing.sm }}>
      <TextField id="pn" label="Full name as it appears on documents" placeholder="Dr N Munthree" value={v.full_name} onChangeText={set('full_name')} />
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}><TextField id="pi" label="Initials" value={v.initials} onChangeText={set('initials')} /></View>
        <View style={{ flex: 2 }}><TextField id="ps" label="Surname" value={v.surname} onChangeText={set('surname')} /></View>
      </View>
      <TextField id="pq" label="Qualifications" value={v.qualifications} onChangeText={set('qualifications')} />
      <TextField id="ph" label="HPCSA number" placeholder="MP 0123456" value={v.hpcsa_number} onChangeText={set('hpcsa_number')} autoCapitalize="characters" />
      <TextField id="pp" label="Practice number" value={v.practice_number} onChangeText={set('practice_number')} keyboardType="number-pad" />
      <Body muted>The app account that signs as this doctor:</Body>
      <Chips label="Account" options={doctors.map((d) => ({ value: d.id, label: d.full_name ?? 'Unnamed account' }))} value={profile} onChange={setProfile} />
      <Button label="Save doctor" onPress={save} />
    </View>
  );
}

function AdminSection({ data, onChange, onProblem }: { data: Awaited<ReturnType<typeof load>>; onChange: () => void; onProblem: (p: string) => void }) {
  const [practice, setPractice] = useState<Practice>(data.practice);
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [search, setSearch] = useState('');
  const [found, setFound] = useState<Person[]>([]);

  async function savePractice() {
    const { error } = await supabase.from('practice').update(practice).eq('id', true);
    if (error) return onProblem(errorText(error));
    onChange();
  }
  async function setSetting(change: Partial<AppSettings>) {
    const { error } = await supabase.from('app_settings').update(change).eq('id', true);
    if (error) return onProblem(errorText(error));
    onChange();
  }
  async function find() {
    const safe = search.replace(/[^\p{L} -]/gu, '').trim();
    if (safe.length < 2) return;
    const { data: rows } = await supabase.from('profiles').select('id, full_name, role').ilike('full_name', `%${safe}%`).limit(10);
    setFound((rows as Person[] | null) ?? []);
  }
  async function setRole(id: string, role: Role) {
    const { error } = await supabase.from('profiles').update({ role }).eq('id', id);
    if (error) return onProblem(errorText(error));
    setFound([]);
    onChange();
  }
  const doctors = data.staff.filter((p) => p.role === 'doctor');

  return (
    <>
      <Card>
        <Heading>Practice details</Heading>
        <TextField id="xn" label="Name" value={practice.name} onChangeText={(name) => setPractice((p) => ({ ...p, name }))} />
        <TextField id="xp" label="Practice number" value={practice.practice_number ?? ''} onChangeText={(practice_number) => setPractice((p) => ({ ...p, practice_number }))} />
        <TextField id="xa" label="Address (printed on sick notes and prescriptions)" value={practice.address ?? ''} multiline onChangeText={(address) => setPractice((p) => ({ ...p, address }))} />
        <TextField id="xt" label="Telephone" value={practice.phone ?? ''} onChangeText={(phone) => setPractice((p) => ({ ...p, phone }))} />
        <TextField id="xe" label="Email" value={practice.email ?? ''} autoCapitalize="none" onChangeText={(email) => setPractice((p) => ({ ...p, email }))} />
        <Button label="Save practice details" variant="secondary" onPress={savePractice} />
      </Card>

      <Card>
        <Heading>Doctors</Heading>
        {data.practitioners.map((p) => (
          editing === p.id
            ? <PractitionerEditor key={p.id} existing={p} doctors={doctors} onSaved={() => { setEditing(null); onChange(); }} onProblem={onProblem} />
            : <Row key={p.id} title={p.full_name} subtitle={`${p.qualifications} · HPCSA ${p.hpcsa_number}`} badge={p.profile_id ? undefined : { text: 'No account', tone: 'attention' }} onPress={() => setEditing(p.id)} />
        ))}
        {editing === 'new'
          ? <PractitionerEditor existing={null} doctors={doctors} onSaved={() => { setEditing(null); onChange(); }} onProblem={onProblem} />
          : <Button label="Add a doctor" variant="secondary" onPress={() => setEditing('new')} />}
      </Card>

      <Card>
        <Heading>Signing sick notes and prescriptions</Heading>
        <Body muted>
          The law arguably requires an advanced electronic signature (AES) for both (ECTA s13(1), Regulation 33). Until an
          accredited AES provider is connected, the safe choice is to print and sign by hand. Take advice from your
          indemnity insurer before switching sick notes to electronic signing.
        </Body>
        <Chips
          label="Sick notes"
          options={[{ value: 'handwritten', label: 'Print and sign by hand' }, { value: 'electronic', label: 'Sign in the app' }]}
          value={data.settings.sick_note_signing}
          onChange={(v) => setSetting({ sick_note_signing: v })}
        />
        <Body>{data.settings.aes_provider ? `Prescriptions: signed with ${data.settings.aes_provider} (Schedules 0–4).` : 'Prescriptions: printed for a handwritten signature (no AES provider connected).'}</Body>
      </Card>

      <Card>
        <Heading>Security</Heading>
        <Checkbox
          label="Staff must use a second step (authenticator code) to see patient data"
          checked={data.settings.require_staff_mfa}
          onChange={(v) => setSetting({ require_staff_mfa: v })}
        />
        {!data.settings.require_staff_mfa ? <Notice tone="error">Switch this back on before real patient data is used.</Notice> : null}
      </Card>

      <Card>
        <Heading>People and roles</Heading>
        {data.staff.map((p) => <Row key={p.id} title={p.full_name ?? 'Unnamed account'} badge={{ text: p.role }} />)}
        <TextField id="ps" label="Find an account by name" value={search} onChangeText={setSearch} />
        <Button label="Find" variant="secondary" onPress={find} />
        {found.map((p) => (
          <View key={p.id} style={{ gap: spacing.xs }}>
            <Row title={p.full_name ?? 'Unnamed account'} badge={{ text: p.role }} />
            <Chips label="Role" options={(['patient', 'staff', 'doctor', 'admin'] as Role[]).map((r) => ({ value: r, label: r }))} value={p.role} onChange={(r) => setRole(p.id, r)} />
          </View>
        ))}
      </Card>
    </>
  );
}

export default function Settings() {
  const { isAdmin } = useAuth();
  const { data, loading, error, reload } = useLoad(load);
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <Screen underHeader onRefresh={reload}>
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      <Loaded loading={loading} error={error}>
        {data ? (
          <>
            <HoursEditor hours={data.hours} onChange={reload} onProblem={setProblem} />
            <ClosedDays blocks={data.blocks} onChange={reload} onProblem={setProblem} />
            {isAdmin ? <AdminSection data={data} onChange={reload} onProblem={setProblem} /> : <Body muted>An admin manages doctors, practice details, signing and security.</Body>}
          </>
        ) : null}
      </Loaded>
    </Screen>
  );
}
