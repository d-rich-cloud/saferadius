import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { LocationPermissionState } from '@/types/location';
import { useThemeColors } from '@/theme/useThemeColors';

type Props = {
  permission: LocationPermissionState;
  errorMessage: string | null;
  onRequestPermission: () => void;
  onOpenSettings: () => void;
};

export function LocationPermissionGate({
  permission,
  errorMessage,
  onRequestPermission,
  onOpenSettings,
}: Props) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();

  if (permission === 'granted' || permission === 'checking') {
    return null;
  }

  const copy = getCopy(permission);

  return (
    <View
      style={[
        styles.overlay,
        {
          backgroundColor: colors.overlay,
          paddingTop: insets.top + 24,
          paddingBottom: insets.bottom + 24,
        },
      ]}
      accessibilityViewIsModal
    >
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.brand, { color: colors.tint }]}>SafeRadius</Text>
        <Text style={[styles.title, { color: colors.text }]}>{copy.title}</Text>
        <Text style={[styles.body, { color: colors.textSecondary }]}>{copy.body}</Text>
        {errorMessage ? (
          <Text style={[styles.error, { color: colors.danger }]}>{errorMessage}</Text>
        ) : null}

        {permission === 'undetermined' || permission === 'denied' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Continue to allow location access"
            onPress={onRequestPermission}
            style={({ pressed }) => [
              styles.primaryButton,
              { backgroundColor: colors.tint, opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <Text style={styles.primaryButtonText}>
              {permission === 'undetermined' ? 'Continue' : 'Try again'}
            </Text>
          </Pressable>
        ) : null}

        {(permission === 'denied' ||
          permission === 'restricted' ||
          permission === 'services_off') && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open device settings"
            onPress={onOpenSettings}
            style={({ pressed }) => [
              styles.secondaryButton,
              {
                borderColor: colors.border,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <Text style={[styles.secondaryButtonText, { color: colors.text }]}>Open Settings</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

function getCopy(permission: LocationPermissionState): { title: string; body: string } {
  switch (permission) {
    case 'services_off':
      return {
        title: 'Turn on Location Services',
        body: 'SafeRadius needs device Location Services enabled to show threats near you. Open Settings, enable Location Services, then return to the app.',
      };
    case 'restricted':
      return {
        title: 'Location access is blocked',
        body: 'Location permission cannot be requested again from the app. Enable location for SafeRadius in system Settings (or check Screen Time / device management), then return here.',
      };
    case 'denied':
      return {
        title: 'Location permission needed',
        body: 'Without location access, SafeRadius cannot show threats or emergency services near you. You can enable permission in Settings.',
      };
    case 'undetermined':
    default:
      return {
        title: 'Allow location while using the app',
        body: 'SafeRadius uses your live GPS location only while the app is open to show nearby crime reports, emergency services, and your selected search radius. We do not track you in the background in v1.',
      };
  }
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    paddingHorizontal: 20,
    zIndex: 20,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 24,
    gap: 12,
  },
  brand: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    lineHeight: 30,
  },
  body: {
    fontSize: 16,
    lineHeight: 24,
  },
  error: {
    fontSize: 14,
    lineHeight: 20,
  },
  primaryButton: {
    marginTop: 8,
    minHeight: 52,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
  },
  secondaryButton: {
    minHeight: 52,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  secondaryButtonText: {
    fontSize: 17,
    fontWeight: '600',
  },
});
