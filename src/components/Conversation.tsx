import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { TextField } from '@/components/inputs';
import { Body, Loaded, Notice } from '@/components/ui';
import { errorText, must, useLoad } from '@/lib/data';
import { formatDateTime } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { colors, radius, spacing } from '@/theme';

type Message = { id: string; body: string; from_practice: boolean; created_at: string };
type Thread = { id: string; subject: string; status: 'open' | 'closed'; patient_id: string };

async function loadConversation(threadId: string) {
  const [thread, messages] = await Promise.all([
    must(supabase.from('message_threads').select('id, subject, status, patient_id').eq('id', threadId).single()),
    must(supabase.from('messages').select('id, body, from_practice, created_at').eq('thread_id', threadId).order('created_at')),
  ]);
  // Reading the thread marks the other side's messages as read.
  await supabase.rpc('mark_thread_read', { p_thread: threadId });
  return { thread: thread as Thread, messages: messages as Message[] };
}

/** One message thread, from either side. `side` decides whose messages sit on the right. */
export function Conversation({ threadId, side, onCloseThread }: { threadId: string; side: 'patient' | 'practice'; onCloseThread?: () => void }) {
  const { data, loading, error, reload } = useLoad(() => loadConversation(threadId), threadId);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function send() {
    if (!draft.trim()) return;
    setBusy(true);
    setProblem(null);
    const { error: sendError } = await supabase.from('messages').insert({ thread_id: threadId, body: draft.trim() });
    setBusy(false);
    if (sendError) return setProblem(errorText(sendError));
    setDraft('');
    reload();
  }

  return (
    <Loaded loading={loading} error={error}>
      {data ? (
        <>
          <Text accessibilityRole="header" style={styles.subject}>{data.thread.subject}</Text>
          {data.messages.map((m) => {
            const mine = (side === 'practice') === m.from_practice;
            return (
              <View key={m.id} style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
                <Text style={styles.who}>{m.from_practice ? 'The practice' : side === 'practice' ? 'Patient' : 'You'}</Text>
                <Text style={styles.text} selectable>{m.body}</Text>
                <Text style={styles.time}>{formatDateTime(m.created_at)}</Text>
              </View>
            );
          })}
          {data.thread.status === 'closed' ? (
            <Notice tone="info">This conversation is closed. Start a new message if you need anything else.</Notice>
          ) : (
            <>
              <TextField id="reply" label="Reply" value={draft} onChangeText={setDraft} multiline maxLength={4000} />
              {problem ? <Notice tone="error">{problem}</Notice> : null}
              <Button label="Send" onPress={send} busy={busy} disabled={!draft.trim()} />
              {onCloseThread ? <Button label="Close this conversation" variant="secondary" onPress={onCloseThread} /> : null}
            </>
          )}
          {side === 'patient' ? <Body muted>Not for emergencies: call 10177 or 112.</Body> : null}
        </>
      ) : null}
    </Loaded>
  );
}

const styles = StyleSheet.create({
  subject: { fontSize: 22, fontWeight: '700', color: colors.ink },
  bubble: { maxWidth: '85%', padding: spacing.md, borderRadius: radius.lg, gap: 4 },
  mine: { alignSelf: 'flex-end', backgroundColor: '#E8E9F8' },
  theirs: { alignSelf: 'flex-start', backgroundColor: colors.white, borderWidth: 1, borderColor: colors.surface2 },
  who: { fontSize: 13, fontWeight: '600', color: colors.slate },
  text: { fontSize: 16, lineHeight: 23, color: colors.text },
  time: { fontSize: 12, color: colors.slate },
});
