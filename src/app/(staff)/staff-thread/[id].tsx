import { useLocalSearchParams } from 'expo-router';

import { Conversation } from '@/components/Conversation';
import { Screen } from '@/components/Screen';

export default function StaffThread() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Screen underHeader>
      <Conversation threadId={id} side="practice" />
    </Screen>
  );
}
