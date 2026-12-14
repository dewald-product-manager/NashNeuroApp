import { useEffect, useState } from 'react';
import { router, Stack, useLocalSearchParams } from 'expo-router';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { PatientEditor } from '@/components/staff/PatientEditor';
import { ActionGrid, Body, Card, Empty, Heading, Loaded, Notice, Row } from '@/components/ui';
import { errorText, must, useLoad } from '@/lib/data';
import { CATEGORY_LABELS, openStoredFile, type DocumentCategory } from '@/lib/files';
import { formatDate, formatDateOnly, formatDateTime, formatRand } from '@/lib/format';
import { fullName, type PatientFile } from '@/lib/patient';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';

type Submission = { id: string; reference: string; created_at: string; status: string; score: number | null; form_templates: { title: string; slug: string } | null };
type Doc = { id: string; title: string; category: DocumentCategory; direction: string; status: string; clinician_hold: boolean; storage_path: string; mime_type: string; created_at: string };
type Note = { id: string; serial: string; status: string; from_date: string; to_date: string; created_at: string };
type Script = { id: string; serial: string; status: string; created_at: string };
type Appointment = { id: string; starts_at: string; status: string; appointment_types: { name: string } | null };
type Payment = { id: string; description: string; amount_cents: number; status: string; created_at: string };

async function loadPatient(id: string) {
  const [file, submissions, docs, notes, scripts, appointments, payments] = await Promise.all([
    must(supabase.from('patients').select('*').eq('id', id).single()),
    must(supabase.from('form_submissions').select('id, reference, created_at, status, score, form_templates(title, slug)').eq('patient_id', id).order('created_at', { ascending: false })),
    must(supabase.from('documents').select('id, title, category, direction, status, clinician_hold, storage_path, mime_type, created_at').eq('patient_id', id).is('voided_at', null).order('created_at', { ascending: false })),
    must(supabase.from('sick_notes').select('id, serial, status, from_date, to_date, created_at').eq('patient_id', id).order('created_at', { ascending: false })),
    must(supabase.from('prescriptions').select('id, serial, status, created_at').eq('patient_id', id).order('created_at', { ascending: false })),
    must(supabase.from('appointments').select('id, starts_at, status, appointment_types(name)').eq('patient_id', id).order('starts_at', { ascending: false }).limit(10)),
    must(supabase.from('payment_requests').select('id, description, amount_cents, status, created_at').eq('patient_id', id).order('created_at', { ascending: false }).limit(10)),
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

export default function PatientDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isDoctor } = useAuth();
  const { data, loading, error, reload } = useLoad(() => loadPatient(id), id);
  const [editing, setEditing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // Opening a patient's file is recorded in their access log (POPIA s23; they can see it in the app).
  useEffect(() => {
    void supabase.rpc('log_patient_view', { p_patient: id, p_what: 'patient file' });
  }, [id]);

  async function open(doc: Doc) {
    setProblem(null);
    try {
      await supabase.rpc('log_patient_view', { p_patient: id, p_what: 'document' });
      await openStoredFile(doc.storage_path, doc.mime_type, doc.title);
    } catch (e) {
      setProblem(errorText(e));
    }
  }

  async function startThread() {
    const { data: thread, error: e } = await supabase
      .from('message_threads')
      .insert({ patient_id: id, subject: 'Message from the practice', category: 'admin' })
      .select('id')
      .single();
    if (e || !thread) return setProblem(errorText(e));
    router.push({ pathname: '/staff-thread/[id]', params: { id: (thread as { id: string }).id } });
  }

  async function newDraft(table: 'sick_notes' | 'prescriptions') {
    const { data: me } = await supabase.from('practitioners').select('id').eq('active', true).order('created_at').limit(1);
    const practitioner = (me as { id: string }[] | null)?.[0]?.id;
    if (!practitioner) return setProblem('Add the doctor under Practice settings first.');
    const row: Record<string, unknown> = table === 'sick_notes'
      ? { patient_id: id, practitioner_id: practitioner, examined_at: new Date().toISOString(), basis: 'examination', fitness: 'unfit', from_date: new Date().toISOString().slice(0, 10), to_date: new Date().toISOString().slice(0, 10) }
      : { patient_id: id, practitioner_id: practitioner };
    const { data: created, error: e } = await supabase.from(table).insert(row).select('id').single();
    if (e || !created) return setProblem(errorText(e));
    const pathname = table === 'sick_notes' ? '/issue-sick-note/[id]' : '/issue-prescription/[id]';
    router.push({ pathname, params: { id: (created as { id: string }).id } });
  }

  const f = data?.file;
  return (
    <Screen underHeader onRefresh={reload}>
      <Stack.Screen options={{ title: f ? fullName(f) : 'Patient' }} />
      {problem ? <Notice tone="error">{problem}</Notice> : null}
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
            </Card>

            <ActionGrid
              actions={[
                { label: 'Message', icon: 'chatbubble-outline', onPress: startThread },
                { label: 'Ask for a form', icon: 'create-outline', onPress: () => router.push({ pathname: '/assign-form', params: { patient: id } }) },
                { label: 'Send a document', icon: 'cloud-upload-outline', onPress: () => router.push({ pathname: '/send-document', params: { patient: id } }) },
                { label: 'Request a payment', icon: 'card-outline', onPress: () => router.push({ pathname: '/request-payment', params: { patient: id } }) },
                { label: 'Sick note', icon: 'medkit-outline', onPress: () => newDraft('sick_notes') },
                { label: 'Prescription', icon: 'document-attach-outline', onPress: () => newDraft('prescriptions') },
              ]}
            />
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
                badge={d.status === 'quarantine' ? { text: 'To check', tone: 'attention' } : d.clinician_hold ? { text: 'Held', tone: 'attention' } : d.status === 'rejected' ? { text: 'Rejected', tone: 'bad' } : undefined}
                onPress={() => open(d)}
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
              <Row key={a.id} title={formatDateTime(a.starts_at)} subtitle={a.appointment_types?.name} badge={{ text: a.status }} />
            ))}

            <Heading>Payments</Heading>
            {data.payments.length === 0 ? <Empty>None.</Empty> : null}
            {data.payments.map((p) => (
              <Row key={p.id} title={formatRand(p.amount_cents)} subtitle={`${p.description} · ${formatDate(p.created_at)}`}
                badge={p.status === 'paid' ? { text: 'Paid', tone: 'good' } : { text: p.status }} />
            ))}
          </>
        ) : null}
      </Loaded>
    </Screen>
  );
}
