import { router } from 'expo-router';

import { Screen } from '@/components/Screen';
import { Body, Empty, Loaded, Row } from '@/components/ui';
import { must, useLoad } from '@/lib/data';
import { formatDate, formatDateOnly } from '@/lib/format';
import { fullName, type PatientFile } from '@/lib/patient';
import { supabase } from '@/lib/supabase';

type Draft = { id: string; created_at: string; created_by: string; patients: Pick<PatientFile, 'title' | 'first_names' | 'surname'> | null };
type NoteDraft = Draft & { from_date: string; to_date: string };

async function load() {
  const [notes, scripts] = (await Promise.all([
    must(supabase.from('sick_notes').select('id, created_at, created_by, from_date, to_date, patients(title, first_names, surname)').eq('status', 'draft')),
    must(supabase.from('prescriptions').select('id, created_at, created_by, patients(title, first_names, surname)').eq('status', 'draft')),
  ])) as unknown as [NoteDraft[], Draft[]];
  const drafts = [
    ...notes.map((n) => ({ ...n, pathname: '/issue-sick-note/[id]' as const, what: `Sick note, ${formatDateOnly(n.from_date)} to ${formatDateOnly(n.to_date)}` })),
    ...scripts.map((s) => ({ ...s, pathname: '/issue-prescription/[id]' as const, what: 'Prescription' })),
  ].sort((a, b) => a.created_at.localeCompare(b.created_at));

  // created_by has no foreign key to profiles, so the names need their own query.
  const ids = [...new Set(drafts.map((d) => d.created_by))];
  const people = ids.length
    ? ((await must(supabase.from('profiles').select('id, full_name').in('id', ids))) as { id: string; full_name: string | null }[])
    : [];
  return drafts.map((d) => ({ ...d, by: people.find((p) => p.id === d.created_by)?.full_name }));
}

/** Sick notes and prescriptions that were prepared but not issued yet, oldest first. */
export default function ToSign() {
  const { data, loading, error, reload } = useLoad(load);
  return (
    <Screen underHeader onRefresh={reload}>
      <Body muted>Drafts wait here until the doctor issues them. The patient cannot see them yet.</Body>
      <Loaded loading={loading} error={error}>
        {data?.length === 0 ? <Empty>Nothing to sign.</Empty> : null}
        {data?.map((d) => (
          <Row
            key={d.id}
            icon={d.what === 'Prescription' ? 'document-attach-outline' : 'medkit-outline'}
            title={d.patients ? fullName(d.patients) : 'Patient'}
            subtitle={`${d.what} · prepared ${d.by ? `by ${d.by} ` : ''}on ${formatDate(d.created_at)}`}
            onPress={() => router.push({ pathname: d.pathname, params: { id: d.id } })}
          />
        ))}
      </Loaded>
    </Screen>
  );
}
