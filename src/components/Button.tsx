import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { colors, minTouchTarget, radius, spacing } from '@/theme';

type Props = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  busy?: boolean;
  disabled?: boolean;
  /** Only as wide as its label, for buttons inside a row. */
  compact?: boolean;
};

export function Button({ label, onPress, variant = 'primary', busy = false, disabled = false, compact = false }: Props) {
  const primary = variant !== 'secondary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        variant === 'primary' ? styles.primary : variant === 'danger' ? styles.danger : styles.secondary,
        compact && styles.compact,
        (disabled || busy) && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={primary ? colors.white : colors.ink} />
      ) : (
        <Text style={[styles.label, { color: primary ? colors.white : colors.ink }]}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: minTouchTarget,
    minWidth: 200,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: { backgroundColor: colors.ink },
  danger: { backgroundColor: colors.danger },
  compact: { minWidth: 0, paddingHorizontal: spacing.md },
  secondary: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.stone },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.85 },
  label: { fontSize: 16, fontWeight: '600' },
});
