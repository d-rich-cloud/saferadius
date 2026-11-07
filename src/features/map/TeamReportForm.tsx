import { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  createTeamReport,
  type TeamReportCategory,
} from '@/features/threats/providers/teamReportsProvider';
import { useTeamStore } from '@/store/teamStore';
import { useThemeColors } from '@/theme/useThemeColors';
import type { ThreatSeverity } from '@/types/threat';

const CATEGORIES: TeamReportCategory[] = [
  'threat',
  'suspicious',
  'medical',
  'hazard',
  'all-clear',
  'other',
];

type Props = {
  visible: boolean;
  latitude: number;
  longitude: number;
  onClose: () => void;
  onCreated?: () => void;
};

export function TeamReportForm({ visible, latitude, longitude, onClose, onCreated }: Props) {
  const colors = useThemeColors();
  const teamId = useTeamStore((s) => s.activeTeamId);
  const [category, setCategory] = useState<TeamReportCategory>('suspicious');
  const [severity, setSeverity] = useState<ThreatSeverity>(3);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError(null);
    if (!teamId) {
      setError('Set an active team in Settings / debug first.');
      return;
    }
    if (!note.trim()) {
      setError('Note is required.');
      return;
    }
    setBusy(true);
    try {
      await createTeamReport({
        teamId,
        category,
        severity,
        note,
        latitude,
        longitude,
      });
      setNote('');
      onCreated?.();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create report');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: colors.overlay }]}>
        <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
          <Text style={[styles.title, { color: colors.text }]}>Team report</Text>
          <Text style={{ color: colors.textSecondary, marginBottom: 8 }}>
            {latitude.toFixed(5)}, {longitude.toFixed(5)} · unverified
          </Text>

          <Text style={[styles.label, { color: colors.text }]}>Category</Text>
          <View style={styles.rowWrap}>
            {CATEGORIES.map((c) => (
              <Pressable
                key={c}
                onPress={() => setCategory(c)}
                accessibilityRole="button"
                accessibilityState={{ selected: category === c }}
                style={[
                  styles.chip,
                  {
                    backgroundColor: category === c ? colors.tint : colors.background,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text style={{ color: category === c ? '#fff' : colors.text, fontWeight: '600' }}>
                  {c}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={[styles.label, { color: colors.text }]}>Severity</Text>
          <View style={styles.rowWrap}>
            {([1, 2, 3, 4, 5] as ThreatSeverity[]).map((s) => (
              <Pressable
                key={s}
                onPress={() => setSeverity(s)}
                accessibilityRole="button"
                accessibilityLabel={`Severity ${s}`}
                style={[
                  styles.sev,
                  {
                    backgroundColor: severity === s ? colors.danger : colors.background,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text style={{ color: severity === s ? '#fff' : colors.text, fontWeight: '700' }}>
                  {s}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={[styles.label, { color: colors.text }]}>Note</Text>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="What did you see?"
            placeholderTextColor={colors.textSecondary}
            multiline
            maxLength={500}
            style={[
              styles.input,
              {
                borderColor: colors.border,
                color: colors.text,
                backgroundColor: colors.background,
              },
            ]}
          />

          {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}

          <View style={styles.actions}>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              style={[styles.btn, { borderColor: colors.border, borderWidth: 1 }]}
            >
              <Text style={{ color: colors.text, fontWeight: '700' }}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={() => void submit()}
              disabled={busy}
              accessibilityRole="button"
              style={[styles.btn, { backgroundColor: colors.tint }]}
            >
              {busy ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={{ color: '#fff', fontWeight: '700' }}>Submit</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    padding: 18,
    gap: 8,
    maxHeight: '90%',
  },
  title: { fontSize: 20, fontWeight: '800' },
  label: { fontWeight: '700', marginTop: 6 },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sev: {
    width: 48,
    height: 48,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    minHeight: 96,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    textAlignVertical: 'top',
  },
  actions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  btn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
