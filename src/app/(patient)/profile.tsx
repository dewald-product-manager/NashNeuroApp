import { StyleSheet, Text } from 'react-native';

import { Button } from '@/components/Button';
import { ComingSoon } from '@/components/ComingSoon';
import { Screen } from '@/components/Screen';
import { useAuth } from '@/providers/AuthProvider';
import { colors } from '@/theme';

export default function PatientProfile() {
  const { profile, session, signOut } = useAuth();

  return (
    <Screen title="Profile">
      <Text style={styles.name}>{profile?.full_name ?? 'Your profile'}</Text>
      <Text style={styles.detail}>{session?.user.email}</Text>
      <ComingSoon what="Your details, medical aid, next of kin and privacy settings, plus a copy of everything the practice holds about you." />
      <Button label="Sign out" variant="secondary" onPress={signOut} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  name: { fontSize: 20, fontWeight: '600', color: colors.text },
  detail: { fontSize: 16, color: colors.slate },
});
