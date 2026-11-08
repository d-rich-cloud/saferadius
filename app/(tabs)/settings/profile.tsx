import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { fetchMyProfile, upsertDisplayName } from '@/features/teams/api';
import { pickAndUploadAvatar } from '@/features/teams/avatarUpload';
import { displayNameSchema } from '@/features/teams/validators';
import { flatStyle } from '@/theme/flatStyle';
import { useThemeColors } from '@/theme/useThemeColors';
import type { Profile } from '@/types/team';

export default function ProfileScreen() {
  const colors = useThemeColors();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetchMyProfile()
      .then((p) => {
        setProfile(p);
        setName(p?.display_name ?? '');
      })
      .catch(() => undefined);
  }, []);

  return (
    <View style={flatStyle([styles.wrap, { backgroundColor: colors.background }])}>
      <Text style={[styles.title, { color: colors.text }]}>Profile</Text>
      {profile?.avatar_url ? (
        <Image source={{ uri: profile.avatar_url }} style={styles.avatar} />
      ) : (
        <View style={[styles.avatar, { backgroundColor: colors.border }]} />
      )}
      <Pressable
        style={[styles.btn, { borderColor: colors.border, borderWidth: 1 }]}
        onPress={() => {
          setBusy(true);
          setError(null);
          void pickAndUploadAvatar()
            .then((url) => setProfile((p) => (p ? { ...p, avatar_url: url } : p)))
            .catch((e: unknown) => {
              if (e instanceof Error && e.message === 'cancelled') return;
              setError(e instanceof Error ? e.message : 'Upload failed');
            })
            .finally(() => setBusy(false));
        }}
      >
        <Text style={{ color: colors.text, fontWeight: '700' }}>Choose avatar</Text>
      </Pressable>

      <Text style={{ color: colors.textSecondary }}>Display name (required)</Text>
      <TextInput
        value={name}
        onChangeText={setName}
        maxLength={40}
        placeholder="Your name"
        placeholderTextColor={colors.textSecondary}
        style={[styles.input, { borderColor: colors.border, color: colors.text }]}
      />
      {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
      <Pressable
        disabled={busy}
        style={[styles.btn, { backgroundColor: colors.tint, opacity: busy ? 0.7 : 1 }]}
        onPress={() => {
          setBusy(true);
          setError(null);
          try {
            const parsed = displayNameSchema.parse(name);
            void upsertDisplayName(parsed)
              .then((p) => setProfile(p))
              .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Save failed'))
              .finally(() => setBusy(false));
          } catch (e) {
            setBusy(false);
            setError(e instanceof Error ? e.message : 'Invalid name');
          }
        }}
      >
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Save</Text>}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: 20, gap: 12 },
  title: { fontSize: 24, fontWeight: '800' },
  avatar: { width: 96, height: 96, borderRadius: 48, alignSelf: 'center' },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    minHeight: 48,
    paddingHorizontal: 12,
  },
  btn: {
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { color: '#fff', fontWeight: '700' },
});
