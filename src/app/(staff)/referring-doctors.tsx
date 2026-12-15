import { useState } from 'react';
import { Linking, View } from 'react-native';

import { Button } from '@/components/Button';
import { TextField } from '@/components/inputs';
import { Screen } from '@/components/Screen';
import { Body, Card, Chips, Empty, Heading, Loaded, Notice, Row } from '@/components/ui';
import { errorText, must, useLoad } from '@/lib/data';
import { formatDate, formatDateTime } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { spacing } from '@/theme';

type Doctor = {
  id: string; full_name: string; email: string | null; phone: string | null; practice_number: string | null; hpcsa_number: string | null;
  doctor_referrals: { received_at: string }[];
};
type Referral = {
  id: string; reference: string; patient_name: string; urgency: 'Routine' | 'Soon' | 'Urgent' | null; received_at: string;
  referring_doctors: { full_name: string; email: string | null; phone: string | null } | null;
};

async function load() {
  const [waiting, doctors] = await Promise.all([
    must(
      supabase
        .from('doctor_referrals')
        .select('id, reference, patient_name, urgency, received_at, referring_doctors(full_name, email, phone)')
        .eq('feedback_status', 'waiting')
        .order('received_at'),
    ),
    must(
      supabase
        .from('referring_doctors')
        .select('id, full_name, email, phone, practice_number, hpcsa_number, doctor_referrals(received_at)')
        .eq('active', true)
        .order('full_name'),
    ),
  ]);
  return { waiting: waiting as unknown as Referral[], doctors: doctors as unknown as Doctor[] };
}

const TONE = { Urgent: 'bad', Soon: 'attention', Routine: 'neutral' } as const;
const EMPTY = { full_name: '', email: '', phone: '', practice_number: '' };

/**
 * Doctors who referred a patient through the website, and the feedback each one
 * is owed. A referral waits here until someone marks the feedback as given.
 */
export default function ReferringDoctors() {
  const { data, loading, error, reload } = useLoad(load);
  const [view, setView] = useState<'waiting' | 'doctors'>('waiting');
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState<typeof EMPTY | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function mark(id: string, feedback_status: 'sent' | 'not_needed') {
    setProblem(null);
    const { error: e } = await supabase.from('doctor_referrals').update({ feedback_status }).eq('id', id);
    if (e) setProblem(errorText(e));
    reload();
  }

  async function add() {
    if (!adding?.full_name.trim()) return setProblem('Enter the doctor\'s name.');
    setProblem(null);
    const { error: e } = await supabase.from('referring_doctors').insert({
      full_name: adding.full_name.trim(),
      email: adding.email.trim().toLowerCase() || null,
      phone: adding.phone.trim() || null,
      practice_number: adding.practice_number.trim() || null,
    });
    if (e) return setProblem(e.code === '23505' ? 'A doctor with this email address is already on the list.' : errorText(e));
    setAdding(null);
    reload();
  }

  // No patient's name goes into the address line or subject: the reference is enough to find the referral.
  const email = (r: Referral) =>
    Linking.openURL(`mailto:${encodeURIComponent(r.referring_doctors?.email ?? '')}?subject=${encodeURIComponent(`Feedback on your referral ${r.reference}`)}`)
      .catch(() => setProblem('No email app is set up on this device.'));

  const words = search.trim().toLowerCase();
  const found = (data?.doctors ?? []).filter((d) =>
    !words || [d.full_name, d.email, d.practice_number].some((v) => v?.toLowerCase().includes(words)));

  return (
    <Screen underHeader onRefresh={reload}>
      <Chips
        options={[{ value: 'waiting', label: `Feedback to give${data?.waiting.length ? ` (${data.waiting.length})` : ''}` }, { value: 'doctors', label: 'All doctors' }]}
        value={view}
        onChange={setView}
      />
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      <Loaded loading={loading} error={error}>
        {view === 'waiting' ? (
          <>
            <Body muted>Details come from the website form. Check that the doctor and the address are right before you send anything about a patient.</Body>
            {data?.waiting.length === 0 ? <Empty>No doctors are waiting for feedback.</Empty> : null}
            {data?.waiting.map((r) => (
              <Card key={r.id}>
                <Row
                  title={r.referring_doctors?.full_name ?? 'Unknown doctor'}
                  subtitle={`Patient: ${r.patient_name}`}
                  detail={`${r.reference} · received ${formatDateTime(r.received_at)}`}
                  badge={r.urgency ? { text: r.urgency, tone: TONE[r.urgency] } : undefined}
                />
                <Body muted>{[r.referring_doctors?.email, r.referring_doctors?.phone].filter(Boolean).join(' · ')}</Body>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                  <Button compact label="Feedback given" onPress={() => mark(r.id, 'sent')} />
                  {r.referring_doctors?.email ? <Button compact variant="secondary" label="Email the doctor" onPress={() => email(r)} /> : null}
                  <Button compact variant="secondary" label="Not needed" onPress={() => mark(r.id, 'not_needed')} />
                </View>
              </Card>
            ))}
          </>
        ) : (
          <>
            <TextField id="doctor-search" label="Find a doctor" value={search} onChangeText={setSearch} autoCapitalize="none" />
            {found.length === 0 ? <Empty>No doctors found.</Empty> : null}
            {found.map((d) => {
              const latest = d.doctor_referrals.map((r) => r.received_at).sort().at(-1);
              return (
                <Row
                  key={d.id}
                  icon="medkit-outline"
                  title={d.full_name}
                  subtitle={[d.email, d.phone, d.practice_number && `Practice ${d.practice_number}`].filter(Boolean).join(' · ')}
                  detail={latest ? `${d.doctor_referrals.length} referral(s), latest ${formatDate(latest)}` : 'No referrals through the website yet'}
                />
              );
            })}
            {adding ? (
              <Card>
                <Heading>Add a doctor</Heading>
                <TextField id="doctor-name" label="Full name" required value={adding.full_name} onChangeText={(v) => setAdding({ ...adding, full_name: v })} maxLength={120} />
                <TextField id="doctor-email" label="Email" value={adding.email} onChangeText={(v) => setAdding({ ...adding, email: v })} keyboardType="email-address" autoCapitalize="none" maxLength={254} />
                <TextField id="doctor-phone" label="Phone" value={adding.phone} onChangeText={(v) => setAdding({ ...adding, phone: v })} keyboardType="phone-pad" maxLength={40} />
                <TextField id="doctor-practice" label="Practice number" value={adding.practice_number} onChangeText={(v) => setAdding({ ...adding, practice_number: v })} maxLength={40} />
                <Button label="Save" onPress={add} />
                <Button label="Cancel" variant="secondary" onPress={() => setAdding(null)} />
              </Card>
            ) : (
              <Button label="Add a doctor" variant="secondary" onPress={() => setAdding(EMPTY)} />
            )}
          </>
        )}
      </Loaded>
    </Screen>
  );
}
