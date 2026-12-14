import { router, useLocalSearchParams } from 'expo-router';

import { Conversation } from '@/components/Conversation';
import { Screen } from '@/components/Screen';
import { supabase } from '@/lib/supabase';

export default function StaffThread() {
  const { id } = useLocalSearchParams<{ id: string }>();
  async function close() {
    await supabase.from('message_threads').update({ status: 'closed' }).eq('id', id);
    router.back();
  }
  return (
    <Screen underHeader>
      <Conversation threadId={id} side="practice" onCloseThread={close} />
    </Screen>
  );
}
