import { TextField } from '@/components/inputs';

/** 09:30 from 9:30, 09h30 or 930 (number keyboards have no colon), or null when it is not a time. */
export function typedToTime(typed: string): string | null {
  const t = typed.trim().match(/^(\d{1,2})\D?(\d{2})$/);
  if (!t || Number(t[1]) > 23 || Number(t[2]) > 59) return null;
  return `${t[1]!.padStart(2, '0')}:${t[2]}`;
}

/** A time of day. The colon appears when the field is left; read it with typedToTime(). */
export function TimeField({ id, label, value, onChangeText }: { id: string; label: string; value: string; onChangeText: (v: string) => void }) {
  return (
    <TextField id={id} label={label} value={value} onChangeText={onChangeText} onBlur={() => onChangeText(typedToTime(value) ?? value)}
      placeholder="HH:MM" keyboardType="number-pad" maxLength={5} />
  );
}
