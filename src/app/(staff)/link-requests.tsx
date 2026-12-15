import { useState } from 'react';
import { View } from 'react-native';

import { ConfirmButton } from '@/components/ConfirmButton';
import { Checkbox, TextField } from '@/components/inputs';
import { Screen } from '@/components/Screen';
import { Body, Card, Empty, Heading, Label, Loaded, Notice, Row } from '@/components/ui';
import { errorText, must, useLoad } from '@/lib/data';
import { formatDateOnly, formatDateTime } from '@/lib/format';
import { fullName, namePattern, type PatientFile } from '@/lib/patient';
import { backend } from '@/lib/backend';
import { useAuth } from '@/providers/AuthProvider';
import { spacing } from '@/theme';

type Request = { id: string; first_names: string; surname: string; id_number: string | null; date_of_birth: string | null; mobile: string | null; created_at: string };

/** Files with the same surname shown for one request. */
const MOST = 50;

async function load() {
  const requests = (await must(
    backend.from('account_link_requests').select('id, first_names, surname, id_number, date_of_birth, mobile, created_at').eq('status', 'pending').order('created_at'),
  )) as Request[];
  // Possible matches: the same ID number, then the same surname and birth date, then the same surname.
  const matches: Record<string, PatientFile[]> = {};
  const cut: Record<string, boolean> = {};
  for (const r of requests) {
    const byId = r.id_number
      ? ((await must(backend.from('patients').select('*').eq('id_number', r.id_number).limit(5))) as PatientFile[])
      : [];
    const sameSurname = () => backend.from('patients').select('*').ilike('surname', namePattern(r.surname));
    const byBirth = r.date_of_birth ? ((await must(sameSurname().eq('date_of_birth', r.date_of_birth).limit(5))) as PatientFile[]) : [];
    const bySurname = (await must(sameSurname().order('first_names').order('date_of_birth').limit(MOST + 1))) as PatientFile[];
    cut[r.id] = bySurname.length > MOST;
    const seen = new Set<string>();
    matches[r.id] = [...byId, ...byBirth, ...bySurname.slice(0, MOST)].filter((p) => !seen.has(p.id) && seen.add(p.id));
  }
  return { requests, matches, cut };
}

const born = (isoDate: string | null) => (isoDate ? formatDateOnly(isoDate) : 'Not given');

/** Links only after the request and the file were compared side by side, and the ID document too unless both numbers match. */
function LinkButton({ request, file, onLink }: { request: Request; file: PatientFile; onLink: () => Promise<void> }) {
  const [checked, setChecked] = useState(false);
  const sameId = Boolean(request.id_number && file.id_number === request.id_number);
  const sameDob = Boolean(request.date_of_birth && file.date_of_birth === request.date_of_birth);
  const asker = `${request.first_names} ${request.surname}`;
  const compare: [string, string, string][] = [
    ['Name', asker, fullName(file)],
    [`ID number (${sameId ? 'same' : 'not the same'})`, request.id_number ?? 'Not given', file.id_number ?? 'Not given'],
    [`Birth date (${sameDob ? 'same' : 'not the same'})`, born(request.date_of_birth), born(file.date_of_birth)],
  ];
  return (
    <ConfirmButton
      label={`Link to ${fullName(file)}`}
      variant={sameId && sameDob ? 'primary' : 'secondary'}
      question={`Link the account of ${asker} to the file of ${fullName(file)}? They will see everything in this file that the practice has released.`}
      confirmLabel="Yes, link them"
      confirmDisabled={!(sameId && sameDob) && !checked}
      onConfirm={onLink}
    >
      {compare.map(([what, asked, onFile]) => (
        <View key={what} style={{ gap: spacing.xs }}>
          <Label>{what}</Label>
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <View style={{ flex: 1 }}><Body muted>Request</Body><Body>{asked}</Body></View>
            <View style={{ flex: 1 }}><Body muted>File</Body><Body>{onFile}</Body></View>
          </View>
        </View>
      ))}
      {sameId && sameDob ? null : <Checkbox label="I checked this person's ID document" checked={checked} onChange={setChecked} />}
    </ConfirmButton>
  );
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
  const [problem, setProblem] = useState<{ id: string; text: string } | null>(null);

  async function link(requestId: string, patientId: string | null) {
    setProblem(null);
    const { error: e } = await backend.rpc('link_account', { p_request: requestId, p_patient: patientId });
    if (e) setProblem({ id: requestId, text: errorText(e) });
    reload();
  }

  async function reject(requestId: string) {
    setProblem(null);
    const { data: rows, error: e } = await backend.from('account_link_requests').update({
      status: 'rejected', note: notes[requestId]?.trim() || null, handled_by: session?.user.id, handled_at: new Date().toISOString(),
    }).eq('id', requestId).eq('status', 'pending').select('id');
    if (e) setProblem({ id: requestId, text: errorText(e) });
    else if (!rows.length) setProblem({ id: requestId, text: 'This has changed. A colleague may have handled it already.' });
    reload();
  }

  return (
    <Screen underHeader onRefresh={reload}>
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
                    <LinkButton request={r} file={p} onLink={() => link(r.id, p.id)} />
                  )}
                </View>
              );
            })}
            {data.cut[r.id] ? <Notice tone="warning">{`Only the first ${MOST} files with this surname are shown. Look the patient up under Patients before you create a new file.`}</Notice> : null}
            {problem?.id === r.id ? <Notice tone="error">{problem.text}</Notice> : null}
            <ConfirmButton
              label="New patient: create a file and link"
              question={`Create a new patient file for ${r.first_names} ${r.surname} and link this account to it?${
                r.id_number && data.matches[r.id]?.some((p) => p.id_number === r.id_number) ? ' Take care: there is already a file with this ID number, shown above.' : ''}`}
              confirmLabel="Yes, create the file"
              onConfirm={() => link(r.id, null)}
            />
            <ConfirmButton label="Reject" variant="danger" question={`Reject the request from ${r.first_names} ${r.surname}?`} confirmLabel="Yes, reject it" onConfirm={() => reject(r.id)}>
              <TextField id={`n-${r.id}`} label="Reason (the person sees it)" value={notes[r.id] ?? ''}
                onChangeText={(v) => setNotes((prev) => ({ ...prev, [r.id]: v }))} maxLength={200} />
            </ConfirmButton>
          </Card>
        ))}
      </Loaded>
    </Screen>
  );
}
