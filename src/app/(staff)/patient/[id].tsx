import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';

import { Button } from '@/components/Button';
import { ConfirmButton } from '@/components/ConfirmButton';
import { Screen } from '@/components/Screen';
import { PatientEditor } from '@/components/staff/PatientEditor';
import { ActionGrid, Body, Card, Empty, Heading, Loaded, Notice, Row } from '@/components/ui';
import { errorText, must, useLoad } from '@/lib/data';
import { CATEGORY_LABELS, type DocumentCategory } from '@/lib/files';
import { formatDate, formatDateOnly, formatDateTime, formatRand, todayIso } from '@/lib/format';
import { fullName, type PatientFile } from '@/lib/patient';
import { backend } from '@/lib/backend';
import { useAuth } from '@/providers/AuthProvider';
import { spacing } from '@/theme';

type Submission = { id: string; reference: string; created_at: string; status: string; score: number | null; form_templates: { title: string; slug: string } | null };
type Doc = { id: string; title: string; category: DocumentCategory; direction: string; status: string; clinician_hold: boolean; created_at: string; voided_at: string | null };
type Note = { id: string; serial: string; status: string; from_date: string; to_date: string; created_at: string };
type Script = { id: string; serial: string; status: string; created_at: string };
type Appointment = { id: string; starts_at: string; status: string; appointment_types: { name: string } | null };
type Payment = { id: string; description: string; amount_cents: number; status: string; created_at: string };

async function loadPatient(id: string) {
  const [file, submissions, docs, notes, scripts, appointments, payments] = await Promise.all([
    must(backend.from('patients').select('*').eq('id', id).single()),
    must(backend.from('form_submissions').select('id, reference, created_at, status, score, form_templates(title, slug)').eq('patient_id', id).order('created_at', { ascending: false })),
    must(backend.from('documents').select('id, title, category, direction, status, clinician_hold, created_at, voided_at').eq('patient_id', id).order('created_at', { ascending: false })),
    must(backend.from('sick_notes').select('id, serial, status, from_date, to_date, created_at').eq('patient_id', id).order('created_at', { ascending: false })),
    must(backend.from('prescriptions').select('id, serial, status, created_at').eq('patient_id', id).order('created_at', { ascending: false })),
    must(backend.from('appointments').select('id, starts_at, status, appointment_types(name)').eq('patient_id', id).order('starts_at', { ascending: false }).limit(10)),
    must(backend.from('payment_requests').select('id, description, amount_cents, status, created_at').eq('patient_id', id).order('created_at', { ascending: false }).limit(10)),
  ]);
  return {
    file: file as PatientFile,
    submissions: submissions as unknown as Submission[],
    docs: docs as Doc[],
    notes: notes as Note[],
    scripts: scripts as Script[],
    appointments: appointments as unknown as Appointment[],
    payments: payments as Payment[],
  };
}

const ISSUED = { draft: { text: 'Draft', tone: 'attention' }, signed: { text: 'Issued', tone: 'good' }, print_to_sign: { text: 'Print and sign', tone: 'attention' }, void: { text: 'Cancelled', tone: 'bad' } } as const;

const BOOKING = {
  requested: { text: 'Asked for', tone: 'attention' }, confirmed: { text: 'Booked', tone: 'good' }, completed: { text: 'Seen', tone: 'good' },
  no_show: { text: 'Did not come', tone: 'bad' }, declined: { text: 'Declined', tone: 'neutral' }, cancelled: { text: 'Cancelled', tone: 'neutral' },
} as const;

const PAYMENT = {
  open: { text: 'Not paid', tone: 'attention' }, pending: { text: 'Card page opened', tone: 'attention' }, paid: { text: 'Paid', tone: 'good' },
  failed: { text: 'Card payment failed', tone: 'bad' }, cancelled: { text: 'Cancelled', tone: 'neutral' },
} as const;
const UNPAID = ['open', 'pending', 'failed'];
const CHECK_PAYSTACK = 'The patient opened the card page. Check Paystack first: they may have paid.';

const DRAFTS = {
  sick_notes: { what: 'sick note', pathname: '/issue-sick-note/[id]' },
  prescriptions: { what: 'prescription', pathname: '/issue-prescription/[id]' },
} as const;
type DraftTable = keyof typeof DRAFTS;

export default function PatientDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isDoctor, session } = useAuth();
  const { data, loading, error, reload } = useLoad(() => loadPatient(id), id);
  const [editing, setEditing] = useState(false);
  // Shown next to what was pressed: 'account', 'actions', or the id of a payment.
  const [problem, setProblem] = useState<{ at: string; text: string } | null>(null);
  const [unlinked, setUnlinked] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<{ table: DraftTable; id: string } | null>(null);
  const [creating, setCreating] = useState(false);

  // Opening a patient's file is recorded in their access log (POPIA s23; they can see it in the app).
  useEffect(() => {
    void backend.rpc('log_patient_view', { p_patient: id, p_what: 'patient file' });
  }, [id]);

  const openDraft = (table: DraftTable, draft: string) => {
    setWaiting(null);
    router.push({ pathname: DRAFTS[table].pathname, params: { id: draft } });
  };

  /** Goes on with a draft that is already there, unless the person really wants a second one. */
  function startDraft(table: DraftTable) {
    setProblem(null);
    const draft = (table === 'sick_notes' ? data?.notes : data?.scripts)?.find((d) => d.status === 'draft');
    if (draft) setWaiting({ table, id: draft.id });
    else void newDraft(table);
  }

  async function newDraft(table: DraftTable) {
    if (creating) return;
    setCreating(true);
    const draft = await createDraft(table);
    setCreating(false);
    if (draft) openDraft(table, draft);
  }

  async function createDraft(table: DraftTable) {
    setProblem(null);
    const { data: doctors, error: doctorsError } = await backend.from('practitioners').select('id, profile_id').eq('active', true).order('created_at');
    if (doctorsError) return setProblem({ at: 'actions', text: errorText(doctorsError) });
    const practitioner = ((doctors as { id: string; profile_id: string | null }[]).find((d) => d.profile_id === session?.user.id) ?? doctors[0])?.id;
    if (!practitioner) return setProblem({ at: 'actions', text: 'Add the doctor under Practice settings first.' });
    const row: Record<string, unknown> = table === 'sick_notes'
      ? { patient_id: id, practitioner_id: practitioner, examined_at: new Date().toISOString(), basis: 'examination', fitness: 'unfit', from_date: todayIso(), to_date: todayIso() }
      : { patient_id: id, practitioner_id: practitioner };
    const { data: created, error: e } = await backend.from(table).insert(row).select('id').single();
    if (e) return setProblem({ at: 'actions', text: errorText(e) });
    return (created as { id: string }).id;
  }

  async function unlink(name: string) {
    setProblem(null);
    const { data: rows, error: e } = await backend.rpc('unlink_account', { p_patient: id });
    if (e) return setProblem({ at: 'account', text: errorText(e) });
    const sent = (rows as { forms: number; uploads: number }[])[0];
    setUnlinked(
      sent && sent.forms + sent.uploads > 0
        ? `Unlinked. This file holds ${sent.forms} form(s) and ${sent.uploads} upload(s) that came from that account. Check that each one really belongs to ${name}.`
        : 'Unlinked. No forms or uploads had come from that account.',
    );
    reload();
  }

  async function settle(payment: Payment, change: { status: 'paid'; provider: 'desk' } | { status: 'cancelled' }) {
    setProblem(null);
    // Only from the status on this screen: the card payment may have come in meanwhile.
    const { data: rows, error: e } = await backend.from('payment_requests').update(change).eq('id', payment.id).eq('status', payment.status).select('id');
    if (e) setProblem({ at: payment.id, text: errorText(e) });
    else if (!rows.length) setProblem({ at: payment.id, text: 'This has changed. Look at the payment again: the patient may have paid or opened the card page.' });
    reload();
  }

  const problemAt = (at: string) => (problem?.at === at ? <Notice tone="error">{problem.text}</Notice> : null);

  const f = data?.file;
  return (
    <Screen underHeader onRefresh={reload}>
      <Stack.Screen options={{ title: f ? fullName(f) : 'Patient' }} />
      <Loaded loading={loading} error={error}>
        {f && editing ? (
          <PatientEditor file={f} onSaved={() => { setEditing(false); reload(); }} />
        ) : f ? (
          <>
            <Card>
              <Heading>{fullName(f)}</Heading>
              <Body muted>
                {[f.id_number, f.date_of_birth ? `born ${formatDateOnly(f.date_of_birth)}` : null, f.sex].filter(Boolean).join(' · ') || 'No ID or date of birth yet'}
              </Body>
              <Body muted>{[f.mobile, f.email].filter(Boolean).join(' · ') || 'No contact details'}</Body>
              {f.medical_aid_scheme ? <Body muted>{`${f.medical_aid_scheme} ${f.medical_aid_plan ?? ''} · ${f.medical_aid_number ?? ''}`}</Body> : null}
              {f.goodx_reference ? <Body muted>GoodX {f.goodx_reference}</Body> : null}
              <Body muted>{f.user_id ? 'Uses the app' : 'Not using the app yet'}</Body>
              <Button label="Edit details" variant="secondary" onPress={() => setEditing(true)} />
              {f.user_id ? (
                <ConfirmButton
                  label="Unlink this account"
                  question={`Unlink the app account from the file of ${fullName(f)}? Whoever uses that account will no longer see this file. Do this when the wrong person was linked.`}
                  confirmLabel="Yes, unlink it"
                  onConfirm={() => unlink(fullName(f))}
                />
              ) : null}
              {problemAt('account')}
              {unlinked ? <Notice tone="warning">{unlinked}</Notice> : null}
            </Card>

            <ActionGrid
              actions={[
                { label: 'Message', icon: 'chatbubble-outline', onPress: () => router.push({ pathname: '/message-patient', params: { patient: id } }) },
                { label: 'Book an appointment', icon: 'calendar-outline', onPress: () => router.push({ pathname: '/book-patient', params: { patient: id } }) },
                { label: 'Ask for a form', icon: 'create-outline', onPress: () => router.push({ pathname: '/assign-form', params: { patient: id } }) },
                { label: 'Send a document', icon: 'cloud-upload-outline', onPress: () => router.push({ pathname: '/send-document', params: { patient: id } }) },
                { label: 'Request a payment', icon: 'card-outline', onPress: () => router.push({ pathname: '/request-payment', params: { patient: id } }) },
                { label: 'Sick note', icon: 'medkit-outline', onPress: () => startDraft('sick_notes') },
                { label: 'Prescription', icon: 'document-attach-outline', onPress: () => startDraft('prescriptions') },
              ]}
            />
            {problemAt('actions')}
            {waiting ? (
              <Card tone="highlight">
                <Body>{`There is already a draft ${DRAFTS[waiting.table].what} for ${fullName(f)}.`}</Body>
                <Button label="Open the draft" onPress={() => openDraft(waiting.table, waiting.id)} />
                <Button label="Start another one" variant="secondary" onPress={() => newDraft(waiting.table)} busy={creating} />
                <Button label="Not now" variant="secondary" onPress={() => setWaiting(null)} />
              </Card>
            ) : null}
            {!isDoctor ? <Body muted>Reception can prepare sick notes and prescriptions; only the doctor can issue them.</Body> : null}

            <Heading>Forms</Heading>
            {data.submissions.length === 0 ? <Empty>No forms yet.</Empty> : null}
            {data.submissions.map((s) => (
              <Row
                key={s.id}
                title={s.form_templates?.title ?? 'Form'}
                subtitle={`${formatDate(s.created_at)} · ${s.reference}${s.score !== null ? ` · score ${s.score}` : ''}`}
                badge={s.status === 'submitted' ? { text: 'New', tone: 'attention' } : s.status === 'filed' ? { text: 'Filed', tone: 'good' } : { text: 'Reviewed' }}
                onPress={() => router.push({ pathname: '/submission/[id]', params: { id: s.id } })}
              />
            ))}

            <Heading>Documents</Heading>
            {data.docs.length === 0 ? <Empty>No documents yet.</Empty> : null}
            {data.docs.map((d) => (
              <Row
                key={d.id}
                icon={d.direction === 'from_patient' ? 'arrow-down-circle-outline' : 'arrow-up-circle-outline'}
                title={d.title}
                subtitle={`${CATEGORY_LABELS[d.category]} · ${d.direction === 'from_patient' ? 'from the patient' : 'to the patient'} · ${formatDate(d.created_at)}`}
                badge={d.voided_at ? { text: 'Withdrawn', tone: 'bad' } : d.status === 'quarantine' ? { text: 'To check', tone: 'attention' } : d.clinician_hold ? { text: 'Held', tone: 'attention' } : d.status === 'rejected' ? { text: 'Rejected', tone: 'bad' } : undefined}
                onPress={() => router.push({ pathname: '/document/[id]', params: { id: d.id } })}
              />
            ))}

            <Heading>Sick notes</Heading>
            {data.notes.length === 0 ? <Empty>None.</Empty> : null}
            {data.notes.map((n) => (
              <Row key={n.id} title={`${formatDateOnly(n.from_date)} to ${formatDateOnly(n.to_date)}`} subtitle={n.serial}
                badge={ISSUED[n.status as keyof typeof ISSUED]}
                onPress={() => router.push({ pathname: '/issue-sick-note/[id]', params: { id: n.id } })} />
            ))}

            <Heading>Prescriptions</Heading>
            {data.scripts.length === 0 ? <Empty>None.</Empty> : null}
            {data.scripts.map((s) => (
              <Row key={s.id} title={formatDate(s.created_at)} subtitle={s.serial}
                badge={ISSUED[s.status as keyof typeof ISSUED]}
                onPress={() => router.push({ pathname: '/issue-prescription/[id]', params: { id: s.id } })} />
            ))}

            <Heading>Appointments</Heading>
            {data.appointments.length === 0 ? <Empty>None.</Empty> : null}
            {data.appointments.map((a) => (
              <Row key={a.id} title={formatDateTime(a.starts_at)} subtitle={a.appointment_types?.name} badge={BOOKING[a.status as keyof typeof BOOKING]} />
            ))}

            <Heading>Payments</Heading>
            {data.payments.length === 0 ? <Empty>None.</Empty> : null}
            {data.payments.map((p) => (
              <View key={p.id} style={{ gap: spacing.sm }}>
                <Row title={formatRand(p.amount_cents)} subtitle={`${p.description} · ${formatDate(p.created_at)}`} badge={PAYMENT[p.status as keyof typeof PAYMENT]} />
                {problemAt(p.id)}
                {UNPAID.includes(p.status) ? (
                  <>
                    <ConfirmButton label="Paid at the desk" question={`Did ${fullName(f)} pay ${formatRand(p.amount_cents)} at the desk? This cannot be undone.`} confirmLabel="Yes, it is paid"
                      onConfirm={() => settle(p, { status: 'paid', provider: 'desk' })}>
                      {p.status === 'pending' ? <Notice tone="warning">{CHECK_PAYSTACK}</Notice> : null}
                    </ConfirmButton>
                    <ConfirmButton label="Cancel this request" question={`Cancel the request to ${fullName(f)} for ${formatRand(p.amount_cents)}? This cannot be undone.`} confirmLabel="Yes, cancel it"
                      onConfirm={() => settle(p, { status: 'cancelled' })}>
                      {p.status === 'pending' ? <Notice tone="warning">{CHECK_PAYSTACK}</Notice> : null}
                    </ConfirmButton>
                  </>
                ) : null}
              </View>
            ))}
          </>
        ) : null}
      </Loaded>
    </Screen>
  );
}
