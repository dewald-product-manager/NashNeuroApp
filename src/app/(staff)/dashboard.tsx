import { StyleSheet, Text } from 'react-native';

import { Button } from '@/components/Button';
import { ComingSoon } from '@/components/ComingSoon';
import { Screen } from '@/components/Screen';
import { useAuth } from '@/providers/AuthProvider';
import { colors } from '@/theme';

export default function StaffDashboard() {
  const { profile, signOut } = useAuth();

  return (
    <Screen title="Practice dashboard">
      <Text style={styles.body}>
        Signed in as {profile?.full_name ?? 'staff'} ({profile?.role}).
      </Text>
      <ComingSoon what="Today's appointments, new form submissions to review, unread messages and documents waiting to be sent." />
      <Button label="Sign out" variant="secondary" onPress={signOut} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { fontSize: 16, lineHeight: 24, color: colors.slate },
});
