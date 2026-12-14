import { useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/Button';
import { TextField } from '@/components/inputs';
import { Screen } from '@/components/Screen';
import { Body, Card, Empty, Heading, Loaded, Notice, Row } from '@/components/ui';
import { errorText, must, useLoad } from '@/lib/data';
import { formatDateOnly, formatDateTime } from '@/lib/format';
import { fullName, type PatientFile } from '@/lib/patient';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import { spacing } from '@/theme';

type Request = { id: string; first_names: string; surname: string; id_number: string | null; date_of_birth: string | null; mobile: string | null; created_at: string };

async function load() {
  const requests = (await must(
    supabase.from('account_link_requests').select('id, first_names, surname, id_number, date_of_birth, mobile, created_at').eq('status', 'pending').order('created_at'),
  )) as Request[];
  // Possible matches: the same ID number, or the same surname.
  const matches: Record<string, PatientFile[]> = {};
  for (const r of requests) {
    const byId = r.id_number
      ? ((await must(supabase.from('patients').select('*').eq('id_number', r.id_number).limit(5))) as PatientFile[])
      : [];
    const bySurname = (await must(supabase.from('patients').select('*').ilike('surname', r.surname).limit(5))) as PatientFile[];
    const seen = new Set<string>();
    matches[r.id] = [...byId, ...bySurname].filter((p) => !seen.has(p.id) && seen.add(p.id));
  }
  return { requests, matches };
}

/**
 * New accounts see nothing clinical until reception matches them to the right
 * patient file. Check the ID number and date of birth against the file (and, if
 * in doubt, phone the patient on the number already on file) before linking.
 */
export default function LinkRequests() {
  const { session } = useAuth();
  const { data, loading, error, reload } = useLoad(load);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);

  async function link(requestId: string, patientId: string | null) {
    setProblem(null);
    const { error: e } = await supabase.rpc('link_account', { p_request: requestId, p_patient: patientId });
    if (e) setProblem(errorText(e));
    reload();
  }

  async function reject(requestId: string) {
    const { error: e } = await supabase.from('account_link_requests').update({
      status: 'rejected', note: notes[requestId]?.trim() || null, handled_by: session?.user.id, handled_at: new Date().toISOString(),
    }).eq('id', requestId);
    if (e) setProblem(errorText(e));
    reload();
  }

  return (
    <Screen underHeader onRefresh={reload}>
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      <Loaded loading={loading} error={error}>
        {data?.requests.length === 0 ? <Empty>No accounts waiting.</Empty> : null}
        {data?.requests.map((r) => (
          <Card key={r.id}>
            <Heading>{`${r.first_names} ${r.surname}`}</Heading>
            <Body muted>
              {[r.id_number && `ID ${r.id_number}`, r.date_of_birth && `born ${formatDateOnly(r.date_of_birth)}`, r.mobile, `asked ${formatDateTime(r.created_at)}`].filter(Boolean).join(' · ')}
            </Body>
            {(data.matches[r.id] ?? []).map((p) => {
              const sameId = Boolean(r.id_number && p.id_number === r.id_number);
              const sameDob = Boolean(r.date_of_birth && p.date_of_birth === r.date_of_birth);
              return (
                <View key={p.id} style={{ gap: spacing.xs }}>
                  <Row
                    title={fullName(p)}
                    subtitle={[p.id_number, p.date_of_birth && formatDateOnly(p.date_of_birth), p.mobile].filter(Boolean).join(' · ')}
                    badge={sameId && sameDob ? { text: 'ID and birth date match', tone: 'good' } : sameId ? { text: 'ID matches', tone: 'attention' } : { text: 'Name only', tone: 'bad' }}
                  />
                  {p.user_id ? <Body muted>Already linked to another account.</Body> : (
                    <Button label={`Link to ${fullName(p)}`} variant={sameId && sameDob ? 'primary' : 'secondary'} onPress={() => link(r.id, p.id)} />
                  )}
                </View>
              );
            })}
            <Button label="New patient: create a file and link" variant="secondary" onPress={() => link(r.id, null)} />
            <TextField id={`n-${r.id}`} label="Reason, if rejecting (the person sees it)" value={notes[r.id] ?? ''}
              onChangeText={(v) => setNotes((prev) => ({ ...prev, [r.id]: v }))} maxLength={200} />
            <Button label="Reject" variant="danger" onPress={() => reject(r.id)} />
          </Card>
        ))}
      </Loaded>
    </Screen>
  );
}
