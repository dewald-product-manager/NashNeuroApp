import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useTablet } from '@/lib/useTablet';
import { colors, minTouchTarget, radius, spacing } from '@/theme';

export function Card({ children, tone = 'plain' }: { children: ReactNode; tone?: 'plain' | 'highlight' }) {
  return <View style={[styles.card, tone === 'highlight' && styles.highlight]}>{children}</View>;
}

export function Heading({ children }: { children: ReactNode }) {
  return (
    <Text accessibilityRole="header" style={styles.heading}>
      {children}
    </Text>
  );
}

export function Body({ children, muted = false }: { children: ReactNode; muted?: boolean }) {
  return <Text style={[styles.body, muted && styles.muted]}>{children}</Text>;
}

export function Label({ children }: { children: ReactNode }) {
  return <Text style={styles.label}>{children}</Text>;
}

type NoticeTone = 'info' | 'warning' | 'error' | 'success';
const NOTICE: Record<NoticeTone, { bg: string; fg: string; icon: keyof typeof Ionicons.glyphMap }> = {
  info: { bg: '#EAF3FB', fg: colors.ink, icon: 'information-circle-outline' },
  warning: { bg: '#FFF6E5', fg: '#7A4B00', icon: 'warning-outline' },
  error: { bg: '#FDECEA', fg: colors.danger, icon: 'alert-circle-outline' },
  success: { bg: '#E7F7F1', fg: '#0F6B50', icon: 'checkmark-circle-outline' },
};

/** A short message in a coloured box. Errors are announced to screen readers. */
export function Notice({ tone = 'info', children }: { tone?: NoticeTone; children: ReactNode }) {
  const look = NOTICE[tone];
  return (
    <View
      style={[styles.notice, { backgroundColor: look.bg }]}
      accessibilityRole={tone === 'error' ? 'alert' : undefined}
      accessibilityLiveRegion={tone === 'error' ? 'polite' : undefined}
    >
      <Ionicons name={look.icon} size={22} color={look.fg} />
      <Text style={[styles.noticeText, { color: look.fg }]}>{children}</Text>
    </View>
  );
}

export function Loading() {
  return (
    <View style={styles.center} accessibilityLabel="Loading">
      <ActivityIndicator size="large" color={colors.ink} />
    </View>
  );
}

/** Loading, an error, or the content. */
export function Loaded({ loading, error, children }: { loading: boolean; error: string | null; children: ReactNode }) {
  if (error) return <Notice tone="error">{error}</Notice>;
  if (loading) return <Loading />;
  return <>{children}</>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <Text style={[styles.body, styles.muted, styles.empty]}>{children}</Text>;
}

type RowProps = {
  title: string;
  subtitle?: string;
  detail?: string;
  badge?: { text: string; tone?: 'neutral' | 'good' | 'attention' | 'bad' };
  icon?: keyof typeof Ionicons.glyphMap;
  onPress?: () => void;
};

/** One line in a list: a title, an optional second line, and a badge or detail on the right. */
export function Row({ title, subtitle, detail, badge, icon, onPress }: RowProps) {
  // A long badge or detail on a phone leaves the text a few letters wide, so it goes underneath there.
  const phone = !useTablet();
  const under = phone && (badge?.text.length ?? 0) > 12;
  const detailUnder = phone && (detail?.length ?? 0) > 12;
  const label = badge ? <Badge tone={badge.tone}>{badge.text}</Badge> : null;
  const content = (
    <>
      {icon ? <Ionicons name={icon} size={24} color={colors.ink} /> : null}
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{title}</Text>
        {subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}
        {under ? <View style={styles.hug}>{label}</View> : null}
        {detailUnder ? <Text style={styles.rowSubtitle}>{detail}</Text> : null}
      </View>
      {under ? null : label}
      {detail && !detailUnder ? <Text style={styles.rowDetail}>{detail}</Text> : null}
      {onPress ? <Ionicons name="chevron-forward" size={20} color={colors.slate} /> : null}
    </>
  );
  if (!onPress) return <View style={styles.row}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, subtitle, badge?.text, detail].filter(Boolean).join(', ')}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const BADGE = {
  neutral: { bg: colors.surface2, fg: colors.slate },
  good: { bg: '#E7F7F1', fg: '#0F6B50' },
  attention: { bg: '#FFF6E5', fg: '#7A4B00' },
  bad: { bg: '#FDECEA', fg: colors.danger },
} as const;

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: keyof typeof BADGE }) {
  return (
    <View style={[styles.badge, { backgroundColor: BADGE[tone].bg }]}>
      <Text style={[styles.badgeText, { color: BADGE[tone].fg }]}>{children}</Text>
    </View>
  );
}

/** A grid of large buttons for the main things a person comes to do. */
export function ActionGrid({ actions }: { actions: { label: string; icon: keyof typeof Ionicons.glyphMap; onPress: () => void; count?: number }[] }) {
  return (
    <View style={styles.grid}>
      {actions.map((a) => (
        <Pressable
          key={a.label}
          accessibilityRole="button"
          accessibilityLabel={a.count ? `${a.label}, ${a.count} waiting` : a.label}
          onPress={a.onPress}
          style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
        >
          <Ionicons name={a.icon} size={28} color={colors.ink} />
          <Text style={styles.tileText}>{a.label}</Text>
          {a.count ? <View style={styles.hug}><Badge tone="attention">{String(a.count)}</Badge></View> : null}
        </Pressable>
      ))}
    </View>
  );
}

/** Choose one of a few options, as large tappable chips. */
export function Chips<T extends string>({
  options, value, onChange, label,
}: { options: { value: T; label: string }[]; value: T | null; onChange: (v: T) => void; label?: string }) {
  return (
    <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => onChange(o.value)}
            style={[styles.chip, selected && styles.chipSelected]}
          >
            <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.surface2,
    padding: spacing.md,
    gap: spacing.sm,
  },
  highlight: { borderColor: colors.sky, borderWidth: 2 },
  heading: { fontSize: 19, fontWeight: '700', color: colors.text, marginTop: spacing.sm },
  body: { fontSize: 16, lineHeight: 24, color: colors.text },
  muted: { color: colors.slate },
  label: { fontSize: 14, fontWeight: '600', color: colors.slate },
  notice: { flexDirection: 'row', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, alignItems: 'flex-start' },
  noticeText: { flex: 1, fontSize: 15, lineHeight: 22 },
  center: { padding: spacing.xl, alignItems: 'center', justifyContent: 'center' },
  empty: { paddingVertical: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: minTouchTarget + 8,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.white,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.surface2,
  },
  pressed: { opacity: 0.7 },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 16, fontWeight: '600', color: colors.text },
  rowSubtitle: { fontSize: 14, color: colors.slate },
  rowDetail: { fontSize: 14, color: colors.slate },
  badge: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.sm },
  badgeText: { fontSize: 13, fontWeight: '600' },
  hug: { alignSelf: 'flex-start' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: {
    flexGrow: 1,
    flexBasis: 150,
    minHeight: 96,
    padding: spacing.md,
    gap: spacing.xs,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.surface2,
    justifyContent: 'center',
  },
  tileText: { fontSize: 16, fontWeight: '600', color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minHeight: minTouchTarget,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.stone,
    backgroundColor: colors.white,
  },
  chipSelected: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { fontSize: 15, color: colors.text },
  chipTextSelected: { color: colors.white, fontWeight: '600' },
});
