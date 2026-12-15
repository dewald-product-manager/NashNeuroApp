import { createContext, useContext } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View, type KeyboardTypeOptions, type TextInputProps } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { typeDate } from '@/lib/format';
import { colors, minTouchTarget, radius, spacing } from '@/theme';

type TextFieldProps = {
  id: string;
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  onBlur?: () => void;
  help?: string;
  error?: string;
  required?: boolean;
  multiline?: boolean;
  placeholder?: string;
  keyboardType?: KeyboardTypeOptions;
  autoComplete?: TextInputProps['autoComplete'];
  autoCapitalize?: TextInputProps['autoCapitalize'];
  maxLength?: number;
  secureTextEntry?: boolean;
};

/**
 * For a device that strangers share: the keyboard learns nothing from what is typed, and offers neither words nor
 * saved details of whoever used it before.
 */
export const SharedDevice = createContext(false);
const FORGETFUL: TextInputProps = {
  autoCorrect: false, spellCheck: false, autoComplete: 'off', textContentType: 'none', importantForAutofill: 'no', contextMenuHidden: true,
};

/** A labelled text box with its help text and error message tied to it for screen readers. */
export function TextField(p: TextFieldProps) {
  const labelId = `${p.id}-label`;
  const shared = useContext(SharedDevice);
  return (
    <View style={styles.field}>
      <Text style={styles.label} nativeID={labelId}>
        {p.label}
        {p.required ? <Text style={styles.required}> (required)</Text> : null}
      </Text>
      {p.help ? <Text style={styles.help}>{p.help}</Text> : null}
      <TextInput
        accessibilityLabelledBy={labelId}
        // iOS does not know accessibilityLabelledBy.
        accessibilityLabel={Platform.OS === 'ios' ? `${p.label}${p.required ? ', required' : ''}` : undefined}
        accessibilityHint={p.error ? `Error: ${p.error}` : undefined}
        style={[styles.input, p.multiline && styles.multiline, p.error ? styles.inputError : null]}
        value={p.value}
        onChangeText={p.onChangeText}
        onBlur={p.onBlur}
        multiline={p.multiline}
        placeholder={p.placeholder}
        placeholderTextColor={colors.slate}
        keyboardType={p.keyboardType}
        autoComplete={p.autoComplete}
        autoCapitalize={p.autoCapitalize}
        maxLength={p.maxLength}
        secureTextEntry={p.secureTextEntry}
        textAlignVertical={p.multiline ? 'top' : 'center'}
        {...(shared ? FORGETFUL : null)}
      />
      {p.error ? <FieldError text={p.error} /> : null}
    </View>
  );
}

type DateFieldProps = Omit<TextFieldProps, 'keyboardType' | 'placeholder' | 'maxLength' | 'multiline'>;

/** A date typed on the number keyboard; the slashes appear by themselves. Read it with typedToIso(). */
export function DateField(p: DateFieldProps) {
  return (
    <TextField {...p} placeholder="DD / MM / YYYY" keyboardType="number-pad" onChangeText={(next) => p.onChangeText(typeDate(next, p.value))} />
  );
}

export function FieldError({ text }: { text: string }) {
  return (
    <Text style={styles.error} accessibilityLiveRegion="polite">
      {text}
    </Text>
  );
}

export function Checkbox({ label, checked, onChange, error }: { label: string; checked: boolean; onChange: (v: boolean) => void; error?: string }) {
  return (
    <View style={styles.field}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        accessibilityLabel={label}
        onPress={() => onChange(!checked)}
        style={styles.checkRow}
      >
        <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={28} color={checked ? colors.ink : colors.slate} />
        <Text style={styles.checkLabel}>{label}</Text>
      </Pressable>
      {error ? <FieldError text={error} /> : null}
    </View>
  );
}

/** A 0-10 style rating as a row of numbered buttons. */
export function Scale({ label, min, max, value, onChange, minLabel, maxLabel, error, required }: {
  label: string; min: number; max: number; value: number | null; onChange: (v: number) => void;
  minLabel?: string; maxLabel?: string; error?: string; required?: boolean;
}) {
  const steps = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>
        {label}
        {required ? <Text style={styles.required}> (required)</Text> : null}
      </Text>
      <View style={styles.scale} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {steps.map((n) => (
          <Pressable
            key={n}
            accessibilityRole="radio"
            accessibilityState={{ selected: value === n }}
            accessibilityLabel={`${n}${n === min && minLabel ? `, ${minLabel}` : ''}${n === max && maxLabel ? `, ${maxLabel}` : ''}`}
            onPress={() => onChange(n)}
            style={[styles.step, value === n && styles.stepSelected]}
          >
            <Text style={[styles.stepText, value === n && styles.stepTextSelected]}>{n}</Text>
          </Pressable>
        ))}
      </View>
      {minLabel || maxLabel ? (
        <View style={styles.scaleEnds}>
          <Text style={styles.help}>{minLabel}</Text>
          <Text style={styles.help}>{maxLabel}</Text>
        </View>
      ) : null}
      {error ? <FieldError text={error} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.xs },
  label: { fontSize: 16, fontWeight: '600', color: colors.text },
  required: { fontWeight: '400', color: colors.slate, fontSize: 14 },
  help: { fontSize: 14, color: colors.slate, lineHeight: 20 },
  input: {
    minHeight: minTouchTarget,
    borderWidth: 1,
    borderColor: colors.stone,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: 16,
    backgroundColor: colors.white,
    color: colors.text,
  },
  multiline: { minHeight: 110 },
  inputError: { borderColor: colors.danger, borderWidth: 2 },
  error: { color: colors.danger, fontSize: 14, lineHeight: 20 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: minTouchTarget },
  checkLabel: { flex: 1, fontSize: 16, lineHeight: 22, color: colors.text },
  scale: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  step: {
    width: minTouchTarget,
    height: minTouchTarget,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.stone,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepSelected: { backgroundColor: colors.ink, borderColor: colors.ink },
  stepText: { fontSize: 17, color: colors.text },
  stepTextSelected: { color: colors.white, fontWeight: '700' },
  scaleEnds: { flexDirection: 'row', justifyContent: 'space-between' },
});
