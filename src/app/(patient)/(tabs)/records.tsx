import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { Body, Empty, Heading, Loaded, Notice, Row } from '@/components/ui';
import { errorText, must, useLoad } from '@/lib/data';
import { CATEGORY_LABELS, openStoredFile, type DocumentCategory } from '@/lib/files';
import { formatDate, formatDateOnly, formatDay } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { colors, radius, spacing } from '@/theme';

type SickNote = { id: string; serial: string; status: string; from_date: string; to_date: string; issued_at: string | null };
type Script = { id: string; serial: string; status: string; issued_at: string | null };
type Doc = {
  id: string; title: string; category: DocumentCategory; direction: 'to_patient' | 'from_patient';
  status: string; storage_path: string; mime_type: string; created_at: string;
};
type Score = { id: string; created_at: string; score: number };

async function loadRecords() {
  const [notes, scripts, docs, scores] = await Promise.all([
    must(supabase.from('sick_notes').select('id, serial, status, from_date, to_date, issued_at').order('issued_at', { ascending: false })),
    must(supabase.from('prescriptions').select('id, serial, status, issued_at').order('issued_at', { ascending: false })),
    must(
      supabase
        .from('documents')
        .select('id, title, category, direction, status, storage_path, mime_type, created_at')
        .is('voided_at', null)
        .order('created_at', { ascending: false }),
    ),
    must(
      supabase
        .from('form_submissions')
        .select('id, created_at, score, form_templates!inner(slug)')
        .eq('form_templates.slug', 'pain-score')
        .not('score', 'is', null)
        .order('created_at', { ascending: false })
        .limit(26),
    ),
  ]);
  return { notes: notes as SickNote[], scripts: scripts as Script[], docs: docs as Doc[], scores: (scores as unknown as Score[]).reverse() };
}

/** Pain over time, as bars from 0 to 10: the outcome a spine patient most wants to see. */
function PainTrend({ scores }: { scores: Score[] }) {
  const recent = scores.slice(-12);
  if (recent.length === 0) return <Empty>Do a pain check-in now and then to see how your pain changes.</Empty>;
  const summary = recent.map((s) => `${formatDate(s.created_at)}: ${s.score}`).join('; ');
  return (
    <View accessible accessibilityLabel={`Pain scores out of 10. ${summary}`} style={styles.chart}>
      {recent.map((s) => (
        <View key={s.id} style={styles.barSlot}>
          <Text style={styles.barValue}>{s.score}</Text>
          <View style={[styles.bar, { height: 8 + (Number(s.score) / 10) * 112 }]} />
          {/* No room for the weekday under a bar. */}
          <Text style={styles.barLabel}>{formatDay(s.created_at).replace(/^\S+\s/, '')}</Text>
        </View>
      ))}
    </View>
  );
}

export default function Records() {
  const { data, loading, error, reload } = useLoad(loadRecords);
  const [openProblem, setOpenProblem] = useState<string | null>(null);

  async function open(doc: Doc) {
    setOpenProblem(null);
    try {
      await openStoredFile(doc.storage_path, doc.mime_type, doc.title);
    } catch (e) {
      setOpenProblem(errorText(e));
    }
  }

  const fromPractice = data?.docs.filter((d) => d.direction === 'to_patient') ?? [];
  const sent = data?.docs.filter((d) => d.direction === 'from_patient') ?? [];

  return (
    <Screen title="My file" onRefresh={reload}>
      <Loaded loading={loading} error={error}>
        {openProblem ? <Notice tone="error">{openProblem}</Notice> : null}

        <Heading>Sick notes</Heading>
        {data?.notes.length === 0 ? <Empty>Sick notes the doctor issues appear here.</Empty> : null}
        {data?.notes.map((n) => (
          <Row
            key={n.id}
            icon="medkit-outline"
            title={`${formatDateOnly(n.from_date)} to ${formatDateOnly(n.to_date)}`}
            subtitle={n.serial}
            badge={
              n.status === 'void' ? { text: 'Cancelled', tone: 'bad' }
                : n.status === 'print_to_sign' ? { text: 'Collect at the practice', tone: 'attention' }
                  : undefined
            }
            onPress={() => router.push({ pathname: '/sick-note/[id]', params: { id: n.id } })}
          />
        ))}

        <Heading>Prescriptions</Heading>
        {data?.scripts.length === 0 ? <Empty>Prescriptions appear here once the doctor issues them.</Empty> : null}
        {data?.scripts.map((s) => (
          <Row
            key={s.id}
            icon="document-attach-outline"
            title={s.issued_at ? formatDate(s.issued_at) : 'Prescription'}
            subtitle={s.serial}
            badge={
              s.status === 'void' ? { text: 'Cancelled', tone: 'bad' }
                : s.status === 'print_to_sign' ? { text: 'Collect at the practice', tone: 'attention' }
                  : undefined
            }
            onPress={() => router.push({ pathname: '/prescription/[id]', params: { id: s.id } })}
          />
        ))}

        <Heading>Pain over time</Heading>
        {data ? <PainTrend scores={data.scores} /> : null}
        <Button label="Do a pain check-in" variant="secondary" onPress={() => router.push('/form/pain-score')} />

        <Heading>From the practice</Heading>
        {fromPractice.length === 0 ? <Empty>Reports, letters and results the practice shares with you appear here.</Empty> : null}
        {fromPractice.map((d) => (
          <Row key={d.id} icon="document-outline" title={d.title} subtitle={`${CATEGORY_LABELS[d.category]} · ${formatDate(d.created_at)}`} onPress={() => open(d)} />
        ))}

        <Heading>You sent</Heading>
        <Body muted>Scans and documents you send are checked by the practice before they join your file.</Body>
        {sent.map((d) => (
          <Row
            key={d.id}
            icon="cloud-done-outline"
            title={d.title}
            subtitle={`${CATEGORY_LABELS[d.category]} · ${formatDate(d.created_at)}`}
            badge={
              d.status === 'quarantine' ? { text: 'Being checked' }
                : d.status === 'rejected' ? { text: 'Not accepted', tone: 'bad' }
                  : { text: 'Filed', tone: 'good' }
            }
            onPress={() => open(d)}
          />
        ))}
        <Button label="Send a scan or document" onPress={() => router.push('/upload')} />
      </Loaded>
    </Screen>
  );
}

const styles = StyleSheet.create({
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.xs,
    padding: spacing.md,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.surface2,
    minHeight: 180,
  },
  barSlot: { flex: 1, alignItems: 'center', gap: 4 },
  bar: { width: '70%', maxWidth: 28, backgroundColor: colors.sky, borderRadius: 4 },
  barValue: { fontSize: 13, color: colors.text, fontWeight: '600' },
  barLabel: { fontSize: 11, color: colors.slate, textAlign: 'center' },
});
