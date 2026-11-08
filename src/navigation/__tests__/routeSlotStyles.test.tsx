import { createElement, type ComponentType, type ReactNode } from 'react';
import TestRenderer, { act } from 'react-test-renderer';

import RootLayout from '../../../app/_layout';
import NotFound from '../../../app/+not-found';
import DebugThreats from '../../../app/debug-threats';
import TabsLayout from '../../../app/(tabs)/_layout';
import MapTab from '../../../app/(tabs)/index';
import SettingsLayout from '../../../app/(tabs)/settings/_layout';
import DeleteAccount from '../../../app/(tabs)/settings/delete-account';
import Zeroize from '../../../app/(tabs)/settings/zeroize';
import SettingsHome from '../../../app/(tabs)/settings/index';
import IntelSources from '../../../app/(tabs)/settings/intel-sources';
import Notifications from '../../../app/(tabs)/settings/notifications';
import Privacy from '../../../app/(tabs)/settings/privacy';
import Profile from '../../../app/(tabs)/settings/profile';
import SignIn from '../../../app/(tabs)/settings/sign-in';
import Teams from '../../../app/(tabs)/settings/teams';
import Terms from '../../../app/(tabs)/settings/terms';

jest.mock('@tanstack/react-query', () => ({
  QueryClient: class QueryClient {},
  QueryClientProvider: ({ children }: { children?: ReactNode }) => children ?? null,
  useQueryClient: () => ({
    invalidateQueries: async () => undefined,
    clear: () => undefined,
  }),
  useQuery: () => ({ isSuccess: false, isLoading: false, data: null }),
}));

jest.mock('react-native-reanimated', () => ({}));
jest.mock('react-native-gesture-handler', () => ({
  GestureHandlerRootView: ({ children }: { children?: ReactNode }) => children ?? null,
}));

jest.mock('expo-router', () => {
  // Slot has to be loaded inside the mock factory so the real module is not evaluated first.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const React = require('react');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Slot } = require('expo-router/build/ui/Slot');
  return {
    Link: ({ asChild, children }: { asChild?: boolean; children?: React.ReactNode }) =>
      asChild
        ? React.createElement(Slot, null, children)
        : React.createElement(React.Fragment, null, children),
    Redirect: () => null,
    Stack: Object.assign(({ children }: { children?: React.ReactNode }) => children ?? null, {
      Screen: () => null,
    }),
    Tabs: Object.assign(({ children }: { children?: React.ReactNode }) => children ?? null, {
      Screen: () => null,
    }),
    useRouter: () => ({
      back: jest.fn(),
      replace: jest.fn(),
      canGoBack: () => true,
    }),
    ThemeProvider: ({ children }: { children?: ReactNode }) => children ?? null,
    DefaultTheme: { colors: {} },
    DarkTheme: { colors: {} },
  };
});

jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(async () => undefined),
  deactivateKeepAwake: jest.fn(),
}));

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(async () => undefined),
  hideAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => false),
  shareAsync: jest.fn(async () => undefined),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: () => true,
  getSupabase: () => {
    const row = {
      select: () => row,
      eq: () => row,
      maybeSingle: async () => ({ data: null, error: null }),
      single: async () => ({ data: null, error: null }),
      upsert: async () => ({ error: null }),
    };
    return {
      auth: {
        getSession: async () => ({ data: { session: null } }),
        getUser: async () => ({ data: { user: null } }),
        onAuthStateChange: () => ({
          data: { subscription: { unsubscribe: () => undefined } },
        }),
        signInWithPassword: async () => ({
          data: { session: { user: { id: 'u1' } }, user: { id: 'u1' } },
          error: null,
        }),
        signUp: async () => ({ data: { session: null, user: null }, error: null }),
        signInWithOtp: async () => ({ error: null }),
        signOut: async () => ({ error: null }),
      },
      from: () => row,
    };
  },
}));

jest.mock('@/features/teams/useTeams', () => ({
  useTeamsBootstrap: () => ({ teams: [], refetch: jest.fn(), isLoading: false }),
}));

jest.mock('@/features/teams/api', () => ({
  fetchMyProfile: jest.fn(async () => null),
  upsertDisplayName: jest.fn(async () => undefined),
  createTeam: jest.fn(),
  fetchTeamMembers: jest.fn(async () => []),
  joinTeam: jest.fn(),
  leaveTeam: jest.fn(),
  regenerateInviteCode: jest.fn(),
  removeMember: jest.fn(),
  setMemberRole: jest.fn(),
}));

jest.mock('@/features/teams/avatarUpload', () => ({
  pickAndUploadAvatar: jest.fn(),
}));

jest.mock('@/features/push/api', () => ({
  fetchNotificationSettings: jest.fn(async () => null),
  registerForPushAsync: jest.fn(async () => 'denied'),
  upsertNotificationSettings: jest.fn(),
  clearPushTokensForUser: jest.fn(async () => undefined),
}));

jest.mock('@/features/privacy/deleteAccount', () => ({
  deleteAccountRemote: jest.fn(),
}));

jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK: 'AFTER_FIRST_UNLOCK',
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-crypto', () => ({
  randomUUID: () => '00000000-0000-4000-8000-000000000001',
  getRandomBytesAsync: async () => new Uint8Array(32),
}));

jest.mock('@/features/auth/signOutHygiene', () => ({
  performSignOutHygiene: jest.fn(async () => undefined),
}));

jest.mock('@/features/services/placesClient', () => ({
  fetchPlacesStatus: jest.fn(async () => 'not_configured'),
}));

jest.mock('@/features/threats/intel/proxyClient', () => ({
  fetchProxyStatus: jest.fn(async () => null),
}));

jest.mock('@/features/location/useUserLocation', () => ({
  useUserLocation: () => ({
    permission: 'undetermined',
    location: null,
    errorMessage: null,
  }),
}));

jest.mock('@/features/threats', () => ({
  useThreats: () => ({
    freshness: 'mock',
    sourceFreshness: [],
    incidents: [],
    isOfflineCache: false,
    kindCounts: { official: 0, realtime_intel: 0, team: 0 },
  }),
}));

jest.mock('@/features/map/MapHomeScreen', () => ({
  MapHomeScreen: () => null,
}));

const routes: { name: string; Screen: ComponentType }[] = [
  { name: 'app/_layout', Screen: RootLayout },
  { name: 'app/(tabs)/_layout', Screen: TabsLayout },
  { name: 'app/(tabs)/index', Screen: MapTab },
  { name: 'app/(tabs)/settings/_layout', Screen: SettingsLayout },
  { name: 'app/(tabs)/settings/index', Screen: SettingsHome },
  { name: 'app/(tabs)/settings/sign-in', Screen: SignIn },
  { name: 'app/(tabs)/settings/teams', Screen: Teams },
  { name: 'app/(tabs)/settings/profile', Screen: Profile },
  { name: 'app/(tabs)/settings/notifications', Screen: Notifications },
  { name: 'app/(tabs)/settings/privacy', Screen: Privacy },
  { name: 'app/(tabs)/settings/terms', Screen: Terms },
  { name: 'app/(tabs)/settings/intel-sources', Screen: IntelSources },
  { name: 'app/(tabs)/settings/zeroize', Screen: Zeroize },
  { name: 'app/(tabs)/settings/delete-account', Screen: DeleteAccount },
  { name: 'app/debug-threats', Screen: DebugThreats },
  { name: 'app/+not-found', Screen: NotFound },
];

function withQuery(node: ReactNode) {
  return node;
}

describe('route Slot styles', () => {
  it.each(routes)('renders $name without a Slot style-array error', async ({ Screen }) => {
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    await act(async () => {
      renderer = TestRenderer.create(withQuery(createElement(Screen)));
    });
    await act(async () => {
      renderer?.unmount();
    });
  });
});
