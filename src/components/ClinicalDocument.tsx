import { StyleSheet, Text, View } from 'react-native';

import { Body, Card, Notice } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import {
  scheduleNote, sickNoteLines,
  type PrescriptionSnapshot, type Signature, type SickNoteSnapshot,
} from '@/lib/clinicalDocs';
import { colors, spacing } from '@/theme';

function Letterhead({ s }: { s: SickNoteSnapshot | PrescriptionSnapshot }) {
  return (
    <View style={styles.letterhead}>
      <Text style={styles.name}>{s.practitioner.name}</Text>
      <Text style={styles.small}>{s.practitioner.qualifications}</Text>
      <Text style={styles.small}>
        HPCSA {s.practitioner.hpcsa_number}
        {s.practitioner.practice_number ? ` · Practice number ${s.practitioner.practice_number}` : ''}
      </Text>
      <Text style={styles.small}>{s.practice.address}</Text>
    </View>
  );
}

/** A signed sick note or prescription as issued: the frozen snapshot, never the draft. */
export function ClinicalDocument({ snapshot, signature }: { snapshot: SickNoteSnapshot | PrescriptionSnapshot; signature: Signature }) {
  const level = signature.signature_level;
  return (
    <Card>
      {signature.status === 'void' ? (
        <Notice tone="error">Cancelled: this document is no longer valid.{signature.void_reason ? ` ${signature.void_reason}` : ''}</Notice>
      ) : null}
      <Letterhead s={snapshot} />
      {snapshot.kind === 'sick_note' ? (
        <>
          <Text accessibilityRole="header" style={styles.title}>Medical certificate</Text>
          {sickNoteLines(snapshot).map((line) => <Body key={line}>{line}</Body>)}
        </>
      ) : (
        <>
          <Text accessibilityRole="header" style={styles.title}>Prescription</Text>
          <Body>{`${snapshot.patient.name} · ID ${snapshot.patient.id_number} · ${snapshot.patient.age} years`}</Body>
          <Body muted>{formatDateTime(snapshot.issued_at)}</Body>
          {snapshot.items.map((i, n) => (
            <View key={`${i.medicine}-${n}`} style={styles.item}>
              <Text style={styles.medicine}>{[i.medicine, i.strength, i.dosage_form].filter(Boolean).join(' ')}</Text>
              <Body>{i.directions}</Body>
              <Text style={styles.small}>
                {`Quantity ${i.quantity}${i.quantity_words ? ` (${i.quantity_words})` : ''} · ${i.repeats ? `${i.repeats} repeat(s)` : 'no repeats'} · ${scheduleNote(i)}`}
              </Text>
            </View>
          ))}
          {snapshot.notes ? <Body>{snapshot.notes}</Body> : null}
        </>
      )}
      <View style={styles.sign}>
        {signature.status === 'void' ? null : signature.status === 'print_to_sign' ? (
          <Notice tone="warning">
            {snapshot.kind === 'prescription'
              ? 'This prescription must be signed by hand. Collect the signed original at the practice: a pharmacy will not accept a copy.'
              : 'This sick note is signed by hand. Collect the signed original at the practice, or ask for a scanned copy here.'}
          </Notice>
        ) : (
          <Text style={styles.small}>
            {level === 'advanced_electronic'
              ? `Signed with an advanced electronic signature (${signature.signature_provider})`
              : 'Signed electronically'} by {snapshot.practitioner.block_letters}
          </Text>
        )}
        {signature.content_sha256 ? <Text style={styles.small} selectable>Reference {snapshot.serial} · fingerprint {signature.content_sha256.slice(0, 16)}</Text> : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  letterhead: { borderBottomWidth: 2, borderBottomColor: colors.ink, paddingBottom: spacing.sm, gap: 2 },
  name: { fontSize: 18, fontWeight: '700', color: colors.ink },
  small: { fontSize: 13, color: colors.slate, lineHeight: 18 },
  title: { fontSize: 18, fontWeight: '700', color: colors.text, marginTop: spacing.sm },
  item: { gap: 2, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.surface2 },
  medicine: { fontSize: 16, fontWeight: '700', color: colors.text },
  sign: { gap: spacing.xs, marginTop: spacing.sm },
});
