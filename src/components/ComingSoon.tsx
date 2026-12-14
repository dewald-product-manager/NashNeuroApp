import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing } from '@/theme';

/** Stands in for a feature that is planned but not built yet. */
export function ComingSoon({ what }: { what: string }) {
  return (
    <View style={styles.card}>
      <Text style={styles.heading}>Coming soon</Text>
      <Text style={styles.body}>{what}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.surface2,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  heading: { fontSize: 16, fontWeight: '700', color: colors.purple },
  body: { fontSize: 16, lineHeight: 24, color: colors.slate },
});
