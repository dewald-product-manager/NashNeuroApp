import { StyleSheet, Text } from 'react-native';

import { ComingSoon } from '@/components/ComingSoon';
import { Screen } from '@/components/Screen';
import { useAuth } from '@/providers/AuthProvider';
import { colors } from '@/theme';

export default function PatientHome() {
  const { profile } = useAuth();
  const firstName = profile?.full_name?.split(' ')[0];

  return (
    <Screen title={firstName ? `Hello, ${firstName}` : 'Welcome'}>
      <Text style={styles.body}>
        Everything from the practice in one place: forms, documents, messages and reminders.
      </Text>
      <ComingSoon what="Your to-do list: forms to complete before your appointment, and your next reminders." />
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { fontSize: 16, lineHeight: 24, color: colors.slate },
});
