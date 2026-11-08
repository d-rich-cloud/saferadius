import TestRenderer, { act } from 'react-test-renderer';

import SignInScreen from '../../../../app/(tabs)/settings/sign-in';
import { useAuthStore } from '@/features/auth/authStore';

const mockBack = jest.fn();

jest.mock('@/features/push/api', () => ({
  clearPushTokensForUser: jest.fn(async () => undefined),
}));

jest.mock('@/features/locationSharing/api', () => ({
  clearMyLocation: jest.fn(async () => undefined),
}));

jest.mock('expo-router', () => ({
  useRouter: () => ({
    back: () => mockBack(),
    replace: jest.fn(),
    canGoBack: () => true,
  }),
}));

jest.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: () => true,
  getSupabase: () => ({
    auth: {
      signInWithPassword: async () => ({
        data: {
          session: { user: { id: 'user-1', email: 'a@test.local' } },
          user: { id: 'user-1', email: 'a@test.local' },
        },
        error: null,
      }),
      signUp: async () => ({ data: { session: null, user: null }, error: null }),
      signInWithOtp: async () => ({ error: null }),
      signOut: async () => ({ error: null }),
      getSession: async () => ({ data: { session: null } }),
      onAuthStateChange: () => ({
        data: { subscription: { unsubscribe: () => undefined } },
      }),
    },
  }),
}));

describe('password sign-in navigation', () => {
  beforeEach(() => {
    mockBack.mockClear();
    useAuthStore.setState({
      ready: true,
      session: null,
      user: null,
      error: null,
      magicLinkSent: false,
    });
  });

  it('leaves the sign-in screen after the password sign-in succeeds', async () => {
    let renderer: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(<SignInScreen />);
    });

    let node = renderer!.root.findByProps({ children: 'Sign in with password' });
    while (node && typeof node.props.onPress !== 'function') {
      node = node.parent ?? undefined;
    }
    await act(async () => {
      node?.props.onPress();
    });

    expect(useAuthStore.getState().user?.id).toBe('user-1');
    expect(mockBack).toHaveBeenCalledTimes(1);
  });
});
