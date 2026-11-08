import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';

import { publishInitialFix } from '@/features/location/initialFix';
import type { LocationPermissionState, UserLocation } from '@/types/location';

const DISTANCE_INTERVAL_METERS = 25;

type UseUserLocationResult = {
  permission: LocationPermissionState;
  location: UserLocation | null;
  errorMessage: string | null;
  isWatching: boolean;
  requestPermission: () => Promise<void>;
  openSystemSettings: () => Promise<void>;
  refreshPermission: () => Promise<void>;
};

function mapPermissionStatus(
  status: Location.PermissionStatus,
  canAskAgain: boolean,
): LocationPermissionState {
  if (status === Location.PermissionStatus.GRANTED) {
    return 'granted';
  }

  // Expo PermissionStatus has no "restricted" value. Parental controls / MDM / "Don't ask
  // again" all surface as denied with canAskAgain=false — treat that as restricted so the UI
  // skips re-prompting and sends the user to Settings.
  if (status === Location.PermissionStatus.DENIED && !canAskAgain) {
    return 'restricted';
  }

  if (status === Location.PermissionStatus.DENIED) {
    return 'denied';
  }

  return 'undetermined';
}

export function useUserLocation(): UseUserLocationResult {
  const [permission, setPermission] = useState<LocationPermissionState>('checking');
  const [location, setLocation] = useState<UserLocation | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isWatching, setIsWatching] = useState(false);
  const subscriptionRef = useRef<Location.LocationSubscription | null>(null);
  const refreshPermissionRef = useRef<() => Promise<void>>(async () => undefined);

  const stopWatching = useCallback(() => {
    subscriptionRef.current?.remove();
    subscriptionRef.current = null;
    setIsWatching(false);
  }, []);

  const startWatching = useCallback(async () => {
    stopWatching();

    const servicesEnabled = await Location.hasServicesEnabledAsync();
    if (!servicesEnabled) {
      setPermission('services_off');
      setErrorMessage('Location services are turned off on this device.');
      return;
    }

    try {
      await publishInitialFix({
        getLastKnown: () => Location.getLastKnownPositionAsync(),
        getCurrent: () =>
          Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          }),
        onFix: (fix) => setLocation(fix),
      });

      subscriptionRef.current = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Balanced,
          distanceInterval: DISTANCE_INTERVAL_METERS,
        },
        (next) => {
          setLocation({
            latitude: next.coords.latitude,
            longitude: next.coords.longitude,
            accuracy: next.coords.accuracy,
            updatedAt: next.timestamp,
          });
        },
      );
      setIsWatching(true);
      setErrorMessage(null);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to read your current location.',
      );
    }
  }, [stopWatching]);

  const refreshPermission = useCallback(async () => {
    const servicesEnabled = await Location.hasServicesEnabledAsync();
    if (!servicesEnabled) {
      stopWatching();
      setPermission('services_off');
      setErrorMessage('Location services are turned off on this device.');
      return;
    }

    const existing = await Location.getForegroundPermissionsAsync();
    const nextPermission = mapPermissionStatus(existing.status, existing.canAskAgain);
    setPermission(nextPermission);

    if (nextPermission === 'granted') {
      await startWatching();
      return;
    }

    stopWatching();
    if (nextPermission === 'denied') {
      setErrorMessage('Location permission is required to show nearby threats.');
    } else if (nextPermission === 'restricted') {
      setErrorMessage(
        'Location access is restricted on this device. Check Screen Time or device management settings.',
      );
    }
  }, [startWatching, stopWatching]);

  useEffect(() => {
    refreshPermissionRef.current = refreshPermission;
  }, [refreshPermission]);

  const requestPermission = useCallback(async () => {
    const servicesEnabled = await Location.hasServicesEnabledAsync();
    if (!servicesEnabled) {
      setPermission('services_off');
      setErrorMessage('Location services are turned off on this device.');
      return;
    }

    const result = await Location.requestForegroundPermissionsAsync();
    const nextPermission = mapPermissionStatus(result.status, result.canAskAgain);
    setPermission(nextPermission);

    if (nextPermission === 'granted') {
      await startWatching();
      return;
    }

    stopWatching();
    if (nextPermission === 'denied') {
      setErrorMessage(
        result.canAskAgain
          ? 'Location permission was denied. You can try again or open Settings.'
          : 'Location permission was denied. Open Settings to enable it.',
      );
    } else if (nextPermission === 'restricted') {
      setErrorMessage(
        'Location access is restricted on this device. Check Screen Time or device management settings.',
      );
    }
  }, [startWatching, stopWatching]);

  const openSystemSettings = useCallback(async () => {
    await Linking.openSettings();
  }, []);

  useEffect(() => {
    // Defer so permission/state sync is not treated as synchronous setState-in-effect.
    const timer = setTimeout(() => {
      void refreshPermissionRef.current();
    }, 0);

    return () => {
      clearTimeout(timer);
      stopWatching();
    };
  }, [stopWatching]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refreshPermissionRef.current();
      }
    });
    return () => sub.remove();
  }, []);

  return {
    permission,
    location,
    errorMessage,
    isWatching,
    requestPermission,
    openSystemSettings,
    refreshPermission,
  };
}
