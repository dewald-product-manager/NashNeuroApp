import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';

import { Button } from '@/components/Button';
import { TextField } from '@/components/inputs';
import { Screen } from '@/components/Screen';
import { Chips, Heading, Loaded, Notice } from '@/components/ui';
import { errorText, must, useLoad } from '@/lib/data';
import { fullName, type PatientFile } from '@/lib/patient';
import { supabase } from '@/lib/supabase';

export default function MessagePatient() {
  const { patient } = useLocalSearchParams<{ patient: string }>();
  const { data, loading, error } = useLoad(
    async () => (await must(supabase.from('patients').select('title, first_names, surname, user_id').eq('id', patient).single())) as PatientFile,
    patient,
  );
  const [category, setCategory] = useState<'admin' | 'clinical'>('admin');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function send() {
    if (!subject.trim() || !body.trim()) return setProblem('Write a subject and a message.');
    setBusy(true);
    setProblem(null);
    const { data: thread, error: e } = await supabase.rpc('start_thread', {
      p_patient: patient, p_subject: subject.trim(), p_category: category, p_body: body.trim(),
    });
    setBusy(false);
    if (e) return setProblem(errorText(e));
    router.replace({ pathname: '/staff-thread/[id]', params: { id: thread as string } });
  }

  return (
    <Screen underHeader>
      <Loaded loading={loading} error={error}>
        {data ? (
          <>
            <Heading>{`To ${fullName(data)}`}</Heading>
            {!data.user_id ? <Notice tone="warning">This patient does not use the app yet. They will only see the message once their account is linked.</Notice> : null}
            <Chips
              label="What is it about?"
              options={[
                { value: 'admin', label: 'Appointments, accounts, admin' },
                { value: 'clinical', label: 'Their condition or treatment' },
              ]}
              value={category}
              onChange={setCategory}
            />
            <TextField id="subject" label="Subject" value={subject} onChangeText={setSubject} maxLength={120} required />
            <TextField id="body" label="Message" value={body} onChangeText={setBody} multiline maxLength={4000} required />
            {problem ? <Notice tone="error">{problem}</Notice> : null}
            <Button label="Send" onPress={send} busy={busy} />
          </>
        ) : null}
      </Loaded>
    </Screen>
  );
}
