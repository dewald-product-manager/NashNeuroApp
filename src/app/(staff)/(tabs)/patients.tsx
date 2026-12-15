import { useState } from 'react';
import { router } from 'expo-router';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/inputs';
import { Body, Empty, Loaded, Row } from '@/components/ui';
import { must, useLoad } from '@/lib/data';
import { formatDateOnly } from '@/lib/format';
import { fullName, namePattern, type PatientFile } from '@/lib/patient';
import { backend } from '@/lib/backend';

const MOST = 40;

async function search(term: string) {
  const q = term.trim();
  const base = backend.from('patients').select('id, title, first_names, surname, id_number, date_of_birth, user_id').limit(MOST);
  if (!q) return (await must(base.order('updated_at', { ascending: false }))) as PatientFile[];
  const safe = namePattern(q);
  const filtered = /^\d{4,}$/.test(safe)
    ? base.ilike('id_number', `${safe}%`)
    : base.search(['surname', 'first_names'], `${safe}%`);
  return (await must(filtered.order('surname'))) as PatientFile[];
}

export default function Patients() {
  const [term, setTerm] = useState('');
  const [applied, setApplied] = useState('');
  const { data, loading, error } = useLoad(() => search(applied), applied);
  const add = <Button label="New patient" variant="secondary" onPress={() => router.push('/new-patient')} />;
  return (
    <Screen title="Patients">
      {add}
      <TextField
        id="search"
        label="Find a patient"
        help="Surname, first name, or the start of an ID number"
        value={term}
        onChangeText={(v) => {
          setTerm(v);
          if (v.trim().length === 0 || v.trim().length >= 2) setApplied(v);
        }}
        autoCapitalize="words"
      />
      <Body muted>Opening a patient&apos;s file is recorded in their access log.</Body>
      <Loaded loading={loading} error={error}>
        {data?.length === 0 ? (
          <>
            <Empty>No patients found.</Empty>
            {applied.trim() ? add : null}
          </>
        ) : null}
        {data?.map((p) => (
          <Row
            key={p.id}
            icon="person-outline"
            title={fullName(p)}
            subtitle={[p.id_number, p.date_of_birth ? formatDateOnly(p.date_of_birth) : null].filter(Boolean).join(' · ') || undefined}
            badge={p.user_id ? { text: 'Uses the app', tone: 'good' } : undefined}
            onPress={() => router.push({ pathname: '/patient/[id]', params: { id: p.id } })}
          />
        ))}
        {data?.length === MOST && applied.trim() ? <Body muted>{`Only the first ${MOST} are shown. Type more of the name, or an ID number.`}</Body> : null}
      </Loaded>
    </Screen>
  );
}
