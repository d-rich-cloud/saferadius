import { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { deletedSenderLabel } from '@/features/chat/senderLabel';
import { useTeamChat } from '@/features/chat/useTeamChat';
import { sanitizePlainText } from '@/features/teams/validators';
import { colorForIncident, SOURCE_STYLES } from '@/theme/sourceStyles';
import { useThemeColors } from '@/theme/useThemeColors';
import type { TeamMessage } from '@/types/team';
import { formatTimeAgo } from '@/utils/time';

type Props = {
  teamId: string | null;
  visible: boolean;
  onOpenCard?: (lat: number, lng: number) => void;
};

export function TeamChatPanel({ teamId, visible, onOpenCard }: Props) {
  const colors = useThemeColors();
  const chat = useTeamChat(teamId, visible);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!teamId) {
    return <Text style={{ color: colors.textSecondary }}>Join or create a team to use chat.</Text>;
  }

  return (
    <View style={{ gap: 8, minHeight: 280 }}>
      {chat.loading ? <ActivityIndicator color={colors.tint} /> : null}
      <FlatList
        data={[...chat.messages].reverse()}
        inverted
        keyExtractor={(item) => item.id}
        onEndReached={() => void chat.loadOlder()}
        style={{ maxHeight: 260 }}
        ListEmptyComponent={
          <Text style={{ color: colors.textSecondary, padding: 8 }}>No messages yet.</Text>
        }
        renderItem={({ item }) => (
          <MessageRow
            message={item}
            onRetry={() => void chat.retry(item)}
            onOpenCard={onOpenCard}
          />
        )}
      />
      {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
      <View style={styles.composer}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Message team"
          placeholderTextColor={colors.textSecondary}
          style={[
            styles.input,
            { borderColor: colors.border, color: colors.text, backgroundColor: colors.background },
          ]}
          maxLength={2000}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send message"
          style={[styles.send, { backgroundColor: colors.tint }]}
          onPress={() => {
            setError(null);
            const body = sanitizePlainText(draft.trim());
            if (!body) return;
            void chat
              .send(body)
              .then(() => setDraft(''))
              .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Failed to send'));
          }}
        >
          <Text style={{ color: '#fff', fontWeight: '800' }}>Send</Text>
        </Pressable>
      </View>
    </View>
  );
}

function MessageRow({
  message,
  onRetry,
  onOpenCard,
}: {
  message: TeamMessage;
  onRetry: () => void;
  onOpenCard?: (lat: number, lng: number) => void;
}) {
  const colors = useThemeColors();
  if (message.deleted_at) {
    return (
      <Text style={{ color: colors.textSecondary, fontStyle: 'italic', paddingVertical: 4 }}>
        Message deleted
      </Text>
    );
  }

  const payload = message.payload ?? {};
  const senderLabel = deletedSenderLabel(message);
  const isCard = message.kind === 'incident_card' || message.kind === 'service_card';
  const lat = typeof payload.latitude === 'number' ? payload.latitude : null;
  const lng = typeof payload.longitude === 'number' ? payload.longitude : null;

  return (
    <Pressable
      onPress={() => {
        if (message._status === 'failed') onRetry();
        else if (isCard && lat != null && lng != null) onOpenCard?.(lat, lng);
      }}
      style={[
        styles.bubble,
        {
          backgroundColor: colors.background,
          borderColor: colors.border,
          opacity: message._status === 'pending' ? 0.7 : 1,
        },
      ]}
    >
      {message.kind === 'incident_card' && typeof payload.kind === 'string' ? (
        <View
          style={[
            styles.swatch,
            {
              backgroundColor: colorForIncident(
                payload.kind as 'official' | 'realtime_intel' | 'team',
                3,
              ),
            },
          ]}
        />
      ) : null}
      {senderLabel ? (
        <Text style={{ color: colors.textSecondary, fontWeight: '700', fontSize: 12 }}>
          {senderLabel}
        </Text>
      ) : null}
      <Text style={{ color: colors.text, fontWeight: isCard ? '700' : '500' }}>{message.body}</Text>
      {typeof payload.verificationLabel === 'string' ? (
        <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
          {payload.verificationLabel}
          {typeof payload.sourceLabel === 'string'
            ? ` · ${SOURCE_STYLES[(payload.kind as 'official') ?? 'official']?.shortLabel ?? payload.sourceLabel}`
            : ''}
        </Text>
      ) : null}
      <Text style={{ color: colors.textSecondary, fontSize: 11 }}>
        {formatTimeAgo(message.created_at)}
        {message._status === 'pending' ? ' · sending…' : ''}
        {message._status === 'failed' ? ' · failed — tap to retry' : ''}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  composer: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: {
    flex: 1,
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
  },
  send: {
    minHeight: 48,
    minWidth: 64,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  bubble: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginVertical: 4,
    gap: 4,
  },
  swatch: { width: 10, height: 10, borderRadius: 3 },
});
