import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { AppState, useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import 'react-native-reanimated';

import { DisplayNameGate } from '@/features/auth/DisplayNameGate';
import { respondToPendingDeviceClear } from '@/features/devices/deviceClear';
import { useAuthStore } from '@/features/auth/authStore';
import { DisclaimerGate } from '@/features/privacy/DisclaimerGate';
import { InviteDeepLinkListener } from '@/features/teams/InviteDeepLinkListener';
import { TeamOnboardingGate } from '@/features/teams/TeamOnboardingGate';
import { assertRequiredPublicEnv } from '@/lib/appEnv';
import { colors } from '@/theme/colors';

export { ErrorBoundary } from 'expo-router';

function DeviceClearWatcher({ client }: { client: QueryClient }) {
  useEffect(() => {
    const run = () => {
      void respondToPendingDeviceClear(client);
    };
    run();
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') run();
    });
    let notificationSub: { remove: () => void } | undefined;
    void import('expo-notifications')
      .then((Notifications) => {
        if (typeof Notifications.addNotificationReceivedListener === 'function') {
          notificationSub = Notifications.addNotificationReceivedListener(() => {
            run();
          });
        }
      })
      .catch(() => undefined);
    return () => {
      appState.remove();
      notificationSub?.remove();
    };
  }, [client]);
  return null;
}

export const unstable_settings = {
  anchor: '(tabs)',
};

SplashScreen.preventAutoHideAsync();

const navigationThemes = {
  light: {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      primary: colors.light.tint,
      background: colors.light.background,
      card: colors.light.surface,
      text: colors.light.text,
      border: colors.light.border,
    },
  },
  dark: {
    ...DarkTheme,
    colors: {
      ...DarkTheme.colors,
      primary: colors.dark.tint,
      background: colors.dark.background,
      card: colors.dark.surface,
      text: colors.dark.text,
      border: colors.dark.border,
    },
  },
};

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
          },
        },
      }),
  );

  useEffect(() => {
    void (async () => {
      try {
        assertRequiredPublicEnv();
      } catch (error) {
        console.error(error);
      }
      try {
        await useAuthStore.getState().init();
      } finally {
        await SplashScreen.hideAsync();
      }
    })();
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <DeviceClearWatcher client={queryClient} />
        <InviteDeepLinkListener />
        <ThemeProvider
          value={colorScheme === 'dark' ? navigationThemes.dark : navigationThemes.light}
        >
          <DisclaimerGate>
            <DisplayNameGate>
              <TeamOnboardingGate>
                <Stack>
                  <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                  <Stack.Screen name="join" options={{ headerShown: false }} />
                  <Stack.Screen name="debug-threats" options={{ title: 'Debug Threats' }} />
                  <Stack.Screen name="+not-found" />
                </Stack>
              </TeamOnboardingGate>
            </DisplayNameGate>
          </DisclaimerGate>
        </ThemeProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
