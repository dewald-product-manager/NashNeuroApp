import { useLocalSearchParams } from 'expo-router';

import { Conversation } from '@/components/Conversation';
import { Screen } from '@/components/Screen';

export default function Thread() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Screen underHeader>
      <Conversation threadId={id} side="patient" />
    </Screen>
  );
}
