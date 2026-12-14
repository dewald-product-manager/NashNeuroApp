import { useState } from 'react';
import { router } from 'expo-router';

import { Button } from '@/components/Button';
import { TextField } from '@/components/inputs';
import { Screen } from '@/components/Screen';
import { Body, Chips, Loaded, Notice } from '@/components/ui';
import { errorText, useLoad } from '@/lib/data';
import { loadMyFile } from '@/lib/patient';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';

export default function NewMessage() {
  const { session } = useAuth();
  const userId = session?.user.id ?? '';
  const { data, loading, error } = useLoad(() => loadMyFile(userId), userId);
  const [category, setCategory] = useState<'admin' | 'clinical'>('admin');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function send() {
    if (!data?.file) return;
    if (!subject.trim() || !body.trim()) return setProblem('Write a subject and a message.');
    setBusy(true);
    setProblem(null);
    try {
      const { data: thread, error: threadError } = await supabase
        .from('message_threads')
        .insert({ patient_id: data.file.id, subject: subject.trim(), category })
        .select('id')
        .single();
      if (threadError) throw threadError;
      const id = (thread as { id: string }).id;
      const { error: messageError } = await supabase.from('messages').insert({ thread_id: id, body: body.trim() });
      if (messageError) throw messageError;
      router.replace({ pathname: '/thread/[id]', params: { id } });
    } catch (e) {
      setProblem(errorText(e));
      setBusy(false);
    }
  }

  return (
    <Screen underHeader>
      <Loaded loading={loading} error={error}>
        {data && !data.file ? (
          <Notice tone="info">
            Messages open once the practice has linked your account to your patient file. Until then, use the
            Ask the practice form under Forms.
          </Notice>
        ) : (
          <>
            <Chips
              label="What is it about?"
              options={[
                { value: 'admin', label: 'Appointments, accounts, admin' },
                { value: 'clinical', label: 'My condition or treatment' },
              ]}
              value={category}
              onChange={setCategory}
            />
            {category === 'clinical' ? (
              <Body muted>The doctor or nurse reads clinical messages. If you feel much worse, phone the practice or go to an emergency unit.</Body>
            ) : null}
            <TextField id="subject" label="Subject" value={subject} onChangeText={setSubject} maxLength={120} required />
            <TextField id="body" label="Message" value={body} onChangeText={setBody} multiline maxLength={4000} required />
            {problem ? <Notice tone="error">{problem}</Notice> : null}
            <Button label="Send" onPress={send} busy={busy} />
          </>
        )}
      </Loaded>
    </Screen>
  );
}
