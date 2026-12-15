import { useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/Button';
import { ConfirmButton } from '@/components/ConfirmButton';
import { DateField, TextField } from '@/components/inputs';
import { Screen } from '@/components/Screen';
import { FormsMode } from '@/components/staff/FormsMode';
import { TimeField, typedToTime } from '@/components/staff/TimeField';
import { Body, Card, Chips, Heading, Label, Loaded, Notice, Row } from '@/components/ui';
import { checkField, tidyField } from '@/forms/field-rules';
import { errorText, must, useLoad } from '@/lib/data';
import { addDays, formatDateTime, typedToIso } from '@/lib/format';
import { backend } from '@/lib/backend';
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
    must(backend.from('availability').select('id, weekday, start_time, end_time, active').order('weekday').order('start_time')),
    must(backend.from('availability_blocks').select('id, starts_at, ends_at, reason').gte('ends_at', new Date().toISOString()).order('starts_at')),
    must(backend.from('practitioners').select('*').order('full_name')),
    must(backend.from('practice').select('name, practice_number, address, phone, email').single()),
    must(backend.from('app_settings').select('require_staff_mfa, sick_note_signing, aes_provider, min_app_version, download_url').single()),
    must(backend.from('profiles').select('id, full_name, role').neq('role', 'patient').order('full_name')),
  ]);
  return {
    hours: hours as Hours[], blocks: blocks as Block[], practitioners: practitioners as Practitioner[],
    practice: practice as Practice, settings: settings as AppSettings, staff: people as Person[],
  };
}

type Data = Awaited<ReturnType<typeof load>>;

const hhmm = (t: string) => t.slice(0, 5);

/** One section's saving: `said` goes next to its button and holds what went wrong, or "Saved.". */
function useSave(onSaved: () => void) {
  const [answer, setAnswer] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const refuse = (text: string) => setAnswer({ ok: false, text });

  /** The change must select the rows it made: none means someone else got there first. */
  async function save(change: Parameters<typeof must>[0]): Promise<boolean> {
    setAnswer(null);
    setBusy(true);
    const failed = await must(change).then(
      (rows) => ((rows as unknown[]).length === 0 ? 'This has changed. Pull down to refresh, then try again.' : null),
      errorText,
    );
    setBusy(false);
    setAnswer(failed ? { ok: false, text: failed } : { ok: true, text: 'Saved.' });
    if (!failed) onSaved();
    return !failed;
  }

  return {
    save, refuse, busy,
    clear: () => setAnswer(null),
    said: answer ? <Notice tone={answer.ok ? 'success' : 'error'}>{answer.text}</Notice> : null,
  };
}

function HoursEditor({ hours, onChange }: { hours: Hours[]; onChange: () => void }) {
  const { save, refuse, busy, said } = useSave(onChange);
  const [day, setDay] = useState('1');
  const [start, setStart] = useState('08:00');
  const [end, setEnd] = useState('13:00');
  function add() {
    const from = typedToTime(start);
    const to = typedToTime(end);
    if (!from || !to) return refuse('Write each time as HH:MM, from 00:00 to 23:59.');
    if (to <= from) return refuse('The end must be after the start.');
    void save(backend.from('availability').insert({ weekday: Number(day), start_time: from, end_time: to }).select('id'));
  }
  const toggle = (h: Hours) => save(backend.from('availability').update({ active: !h.active }).eq('id', h.id).eq('active', h.active).select('id'));
  return (
    <Card>
      <Heading>Consulting hours</Heading>
      <Body muted>Patients can ask for times inside these hours. Bookings stay requests until reception confirms them.</Body>
      {hours.map((h) => (
        <Row key={h.id} title={`${DAYS[h.weekday]} ${hhmm(h.start_time)}–${hhmm(h.end_time)}`} badge={h.active ? { text: 'On', tone: 'good' } : { text: 'Off' }} onPress={() => toggle(h)} />
      ))}
      <Chips label="Day" options={DAYS.map((d, i) => ({ value: String(i), label: d.slice(0, 3) }))} value={day} onChange={setDay} />
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}><TimeField id="hs" label="From" value={start} onChangeText={setStart} /></View>
        <View style={{ flex: 1 }}><TimeField id="he" label="To" value={end} onChangeText={setEnd} /></View>
      </View>
      {said}
      <Button label="Add these hours" variant="secondary" onPress={add} busy={busy} />
    </Card>
  );
}

function ClosedDays({ blocks, onChange }: { blocks: Block[]; onChange: () => void }) {
  const { save, refuse, busy, said } = useSave(onChange);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [reason, setReason] = useState('');
  async function add() {
    const first = typedToIso(from);
    const last = typedToIso(to.trim() || from);
    if (!first || !last) return refuse('Write the first and last closed day as DD / MM / YYYY.');
    if (last < first) return refuse('The last day must not be before the first day.');
    const saved = await save(backend.from('availability_blocks').insert({
      starts_at: new Date(`${first}T00:00:00+02:00`).toISOString(),
      ends_at: new Date(`${addDays(last, 1)}T00:00:00+02:00`).toISOString(),
      reason: reason.trim() || null,
    }).select('id'));
    if (!saved) return;
    setFrom('');
    setTo('');
    setReason('');
  }
  const remove = (id: string) => save(backend.from('availability_blocks').delete().eq('id', id).select('id'));
  return (
    <Card>
      <Heading>Closed days</Heading>
      <Body muted>Theatre days, leave and public holidays. Tap one to remove it.</Body>
      {blocks.map((b) => (
        <Row key={b.id} title={`${formatDateTime(b.starts_at)} to ${formatDateTime(b.ends_at)}`} subtitle={b.reason ?? undefined} onPress={() => remove(b.id)} />
      ))}
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}><DateField id="bf" label="First day" value={from} onChangeText={setFrom} /></View>
        <View style={{ flex: 1 }}><DateField id="bt" label="Last day" value={to} onChangeText={setTo} /></View>
      </View>
      <TextField id="br" label="Reason (staff only)" value={reason} onChangeText={setReason} maxLength={200} />
      {said}
      <Button label="Close these days" variant="secondary" onPress={add} busy={busy} />
    </Card>
  );
}

const NEEDED = 'Fill this in. It is printed on sick notes and prescriptions.';

function PractitionerEditor({ existing, doctors, onSaved }: { existing: Practitioner | null; doctors: Person[]; onSaved: () => void }) {
  const { save, refuse, busy, said } = useSave(onSaved);
  const [v, setV] = useState({
    full_name: existing?.full_name ?? '', initials: existing?.initials ?? '', surname: existing?.surname ?? '',
    qualifications: existing?.qualifications ?? '', hpcsa_number: existing?.hpcsa_number ?? '', practice_number: existing?.practice_number ?? '',
  });
  const [profile, setProfile] = useState<string | null>(existing?.profile_id ?? null);
  const [errors, setErrors] = useState<Partial<typeof v>>({});
  const set = (k: keyof typeof v) => (value: string) => setV((prev) => ({ ...prev, [k]: value }));
  function submit() {
    const wrong: Partial<typeof v> = {};
    for (const k of ['full_name', 'initials', 'surname', 'qualifications', 'hpcsa_number'] as const) {
      if (!v[k].trim()) wrong[k] = NEEDED;
    }
    const hpcsa = checkField('hpcsa', v.hpcsa_number);
    if (hpcsa) wrong.hpcsa_number = hpcsa;
    const practice = checkField('practiceNumber', v.practice_number);
    if (practice) wrong.practice_number = practice;
    setErrors(wrong);
    if (Object.keys(wrong).length > 0) return refuse('Not saved yet. Put right the fields marked in red.');
    const row = {
      full_name: v.full_name.trim(), initials: v.initials.trim().toUpperCase(), surname: v.surname.trim(),
      qualifications: v.qualifications.trim(), hpcsa_number: tidyField('hpcsa', v.hpcsa_number),
      practice_number: tidyField('practiceNumber', v.practice_number) || null, profile_id: profile,
    };
    void save(
      existing
        ? backend.from('practitioners').update(row).eq('id', existing.id).select('id')
        : backend.from('practitioners').insert(row).select('id'),
    );
  }
  return (
    <View style={{ gap: spacing.sm }}>
      <TextField id="pn" label="Full name as it appears on documents" placeholder="Dr N Munthree" value={v.full_name} onChangeText={set('full_name')} error={errors.full_name} />
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}><TextField id="pi" label="Initials" value={v.initials} onChangeText={set('initials')} error={errors.initials} /></View>
        <View style={{ flex: 2 }}><TextField id="ps" label="Surname" value={v.surname} onChangeText={set('surname')} error={errors.surname} /></View>
      </View>
      <TextField id="pq" label="Qualifications" value={v.qualifications} onChangeText={set('qualifications')} error={errors.qualifications} />
      <TextField id="ph" label="HPCSA number" placeholder="MP 0123456" value={v.hpcsa_number} onChangeText={set('hpcsa_number')} error={errors.hpcsa_number} autoCapitalize="characters" />
      <TextField id="pp" label="Practice number (optional)" value={v.practice_number} onChangeText={set('practice_number')} error={errors.practice_number} keyboardType="number-pad" />
      <Body muted>The app account that signs as this doctor:</Body>
      <Chips label="Account" options={doctors.map((d) => ({ value: d.id, label: d.full_name ?? 'Unnamed account' }))} value={profile} onChange={setProfile} />
      {said}
      <Button label="Save doctor" onPress={submit} busy={busy} />
    </View>
  );
}

function PracticeDetails({ data, onChange }: { data: Data; onChange: () => void }) {
  const { save, refuse, busy, said } = useSave(onChange);
  const [practice, setPractice] = useState<Practice>(data.practice);
  function submit() {
    if (!practice.name.trim()) return refuse('Fill in the name of the practice.');
    void save(backend.from('practice').update(practice).eq('id', true).select('id'));
  }
  return (
    <Card>
      <Heading>Practice details</Heading>
      <TextField id="xn" label="Name" value={practice.name} onChangeText={(name) => setPractice((p) => ({ ...p, name }))} />
      <TextField id="xp" label="Practice number" value={practice.practice_number ?? ''} onChangeText={(practice_number) => setPractice((p) => ({ ...p, practice_number }))} />
      <TextField id="xa" label="Address (printed on sick notes and prescriptions)" value={practice.address ?? ''} multiline onChangeText={(address) => setPractice((p) => ({ ...p, address }))} />
      <TextField id="xt" label="Telephone" value={practice.phone ?? ''} onChangeText={(phone) => setPractice((p) => ({ ...p, phone }))} />
      <TextField id="xe" label="Email" value={practice.email ?? ''} autoCapitalize="none" onChangeText={(email) => setPractice((p) => ({ ...p, email }))} />
      {said}
      <Button label="Save practice details" variant="secondary" onPress={submit} busy={busy} />
    </Card>
  );
}

function Doctors({ data, onChange }: { data: Data; onChange: () => void }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const doctors = data.staff.filter((p) => p.role === 'doctor');
  const edit = (id: string) => {
    setSaved(false);
    setEditing(id);
  };
  const done = () => {
    setSaved(true);
    setEditing(null);
    onChange();
  };
  return (
    <Card>
      <Heading>Doctors</Heading>
      {data.practitioners.map((p) => (
        editing === p.id
          ? <PractitionerEditor key={p.id} existing={p} doctors={doctors} onSaved={done} />
          : <Row key={p.id} title={p.full_name} subtitle={`${p.qualifications} · HPCSA ${p.hpcsa_number}`} badge={p.profile_id ? undefined : { text: 'No account', tone: 'attention' }} onPress={() => edit(p.id)} />
      ))}
      {saved ? <Notice tone="success">Saved.</Notice> : null}
      {editing === 'new'
        ? <PractitionerEditor existing={null} doctors={doctors} onSaved={done} />
        : <Button label="Add a doctor" variant="secondary" onPress={() => edit('new')} />}
    </Card>
  );
}

// The accredited providers the database accepts (app_settings_aes_provider).
const PROVIDERS = ['LAWtrust (Altron Security)', 'TrustFactory', 'Impression Signatures'];

function Signing({ settings, onChange }: { settings: AppSettings; onChange: () => void }) {
  const { save, said } = useSave(onChange);
  const change = (next: Partial<AppSettings>) => save(backend.from('app_settings').update(next).eq('id', true).select('id'));
  return (
    <Card>
      <Heading>Signing sick notes and prescriptions</Heading>
      <Body muted>
        The app makes the document as a PDF. The doctor prints it and signs it by hand, or signs the PDF with an
        accredited signature provider that the practice has an account with.
      </Body>
      <Label>The practice&apos;s signature provider</Label>
      <Chips
        label="Signature provider"
        options={[{ value: '', label: 'None, sign by hand' }, ...PROVIDERS.map((p) => ({ value: p, label: p }))]}
        value={settings.aes_provider ?? ''}
        onChange={(v) => change({ aes_provider: v || null })}
      />
      <Body muted>
        Choosing a provider does not sign anything by itself. The doctor signs the PDF in that provider&apos;s app or
        website and adds the signed file here. Schedule 5 and higher stay signed by hand.
      </Body>
      <Label>Sick notes</Label>
      <Chips
        label="Sick notes"
        options={[{ value: 'handwritten', label: 'By hand or with the provider' }, { value: 'electronic', label: 'Sign in the app' }]}
        value={settings.sick_note_signing}
        onChange={(v) => change({ sick_note_signing: v })}
      />
      <Body muted>
        Signing in the app is a simpler signature, not one from an accredited provider. Ask your indemnity insurer before
        you choose it for sick notes.
      </Body>
      {said}
    </Card>
  );
}

function Security({ settings, onChange }: { settings: AppSettings; onChange: () => void }) {
  const { refreshMfa } = useAuth();
  const { save, busy, said } = useSave(onChange);
  const change = (on: boolean) => save(backend.from('app_settings').update({ require_staff_mfa: on }).eq('id', true).select('id'));
  async function switchOn() {
    // Someone signed in without a code is asked for one now, not when their next request comes back empty.
    if (await change(true)) await refreshMfa();
  }
  return (
    <Card>
      <Heading>Security</Heading>
      <Body>Second step for staff: a code from an authenticator app, besides the password.</Body>
      {settings.require_staff_mfa ? (
        <ConfirmButton
          label="Switch the second step off"
          variant="danger"
          question="Switch off the second step for all staff? Anyone who gets hold of one staff password can then open every patient file. Do not do this while the app holds real patient data."
          confirmLabel="Switch it off"
          onConfirm={async () => {
            await change(false);
          }}
        />
      ) : (
        <>
          <Notice tone="error">The second step is off. Switch it back on before real patient data is used.</Notice>
          <Button label="Switch the second step on" onPress={switchOn} busy={busy} />
        </>
      )}
      {said}
    </Card>
  );
}

const ROLES: Record<Role, { label: string; means: string }> = {
  patient: { label: 'Patient', means: 'They will see only their own file, and no other patient.' },
  staff: { label: 'Reception', means: 'They will see every patient file, the diary, messages and payments. They cannot sign sick notes or prescriptions.' },
  doctor: { label: 'Doctor', means: 'They will see every patient file, and can sign sick notes and prescriptions.' },
  admin: { label: 'Admin', means: 'They will see every patient file, and can change these settings and what other people may see. They cannot sign sick notes or prescriptions.' },
};
const nameOf = (p: Person) => p.full_name ?? 'Unnamed account';

function People({ staff, onChange }: { staff: Person[]; onChange: () => void }) {
  const { session } = useAuth();
  const [search, setSearch] = useState('');
  const [found, setFound] = useState<Person[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const { save, refuse, clear, said } = useSave(() => {
    setFound([]);
    setOpen(null);
    onChange();
  });

  async function find() {
    clear();
    setFound([]);
    setOpen(null);
    const safe = search.replace(/[^\p{L}\p{M}'’ -]/gu, '').trim();
    if (safe.length < 2) return refuse('Type at least two letters of the name.');
    const { rows, problem } = await must(
      backend.from('profiles').select('id, full_name, role').ilike('full_name', `%${safe}%`).order('full_name').limit(10),
    ).then((r) => ({ rows: r as Person[], problem: null }), (e) => ({ rows: [] as Person[], problem: errorText(e) }));
    if (problem) return refuse(problem);
    if (rows.length === 0) return refuse('No account with that name. The person must first make an account in the app.');
    setFound(rows);
  }

  const person = (p: Person) => {
    const badge = { text: ROLES[p.role].label };
    if (p.id === session?.user.id) return <Row key={p.id} title={nameOf(p)} subtitle="This is you. Another admin can change your role." badge={badge} />;
    const toggle = () => {
      clear();
      setRole(p.role);
      setOpen(open === p.id ? null : p.id);
    };
    return (
      <View key={p.id} style={{ gap: spacing.sm }}>
        <Row title={nameOf(p)} badge={badge} onPress={toggle} />
        {open === p.id && role ? (
          <>
            <Chips label={`Role of ${nameOf(p)}`} options={(Object.keys(ROLES) as Role[]).map((r) => ({ value: r, label: ROLES[r].label }))} value={role} onChange={setRole} />
            {role !== p.role ? (
              <ConfirmButton
                key={role}
                label={`Change to ${ROLES[role].label}`}
                question={`Change ${nameOf(p)} from ${ROLES[p.role].label} to ${ROLES[role].label}? ${ROLES[role].means}`}
                confirmLabel="Change the role"
                onConfirm={async () => {
                  await save(backend.from('profiles').update({ role }).eq('id', p.id).eq('role', p.role).select('id'));
                }}
              />
            ) : null}
          </>
        ) : null}
      </View>
    );
  };

  return (
    <Card>
      <Heading>People and roles</Heading>
      <Body muted>Tap a person to change what they may see.</Body>
      {staff.map(person)}
      <TextField id="pf" label="Find an account by name" value={search} onChangeText={setSearch} />
      <Button label="Find" variant="secondary" onPress={find} />
      {found.filter((p) => !staff.some((s) => s.id === p.id)).map(person)}
      {said}
    </Card>
  );
}

export default function Settings() {
  const { isAdmin } = useAuth();
  const { data, loading, error, reload } = useLoad(load);
  return (
    <Screen underHeader onRefresh={reload}>
      <FormsMode />
      <Loaded loading={loading} error={error}>
        {data ? (
          <>
            <HoursEditor hours={data.hours} onChange={reload} />
            <ClosedDays blocks={data.blocks} onChange={reload} />
            {isAdmin ? (
              <>
                <PracticeDetails data={data} onChange={reload} />
                <Doctors data={data} onChange={reload} />
                <Signing settings={data.settings} onChange={reload} />
                <Security settings={data.settings} onChange={reload} />
                <People staff={data.staff} onChange={reload} />
              </>
            ) : <Body muted>An admin manages doctors, practice details, signing and security.</Body>}
          </>
        ) : null}
      </Loaded>
    </Screen>
  );
}
