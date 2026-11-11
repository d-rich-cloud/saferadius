import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { useAuthStore } from '@/features/auth/authStore';
import { secureAuthStorage } from '@/lib/secureAuthStorage';

const mockMemory = new Map<string, string>();
const STORAGE_KEY = 'sb-test-auth-token';

jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK: 'AFTER_FIRST_UNLOCK',
  getItemAsync: async (key: string) => mockMemory.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => {
    mockMemory.set(key, value);
  },
  deleteItemAsync: async (key: string) => {
    mockMemory.delete(key);
  },
}));

jest.mock('@/features/push/api', () => ({
  clearPushTokensForUser: jest.fn(async () => undefined),
}));

jest.mock('@/features/locationSharing/api', () => ({
  clearMyLocation: jest.fn(async () => undefined),
}));

function makeClient(): SupabaseClient {
  return createClient('http://127.0.0.1:54321', 'test-anon-key', {
    auth: {
      persistSession: true,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storage: secureAuthStorage,
      storageKey: STORAGE_KEY,
    },
  });
}

let mockClient = makeClient();

jest.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: () => true,
  getSupabase: () => mockClient,
}));

function persistedSession() {
  return {
    access_token: `access-${'a'.repeat(2500)}`,
    refresh_token: 'refresh-token',
    expires_at: Math.floor(Date.now() / 1000) + 60 * 60,
    expires_in: 3600,
    token_type: 'bearer',
    user: { id: 'user-persist', email: 'persist@test.local' },
  };
}

describe('auth session persistence', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    mockMemory.clear();
    mockClient = makeClient();
    useAuthStore.setState({
      ready: false,
      session: null,
      user: null,
      error: null,
      magicLinkSent: false,
    });
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 204,
      json: async () => ({}),
      text: async () => '',
    })) as unknown as typeof fetch;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('restores a stored session when the client initializes', async () => {
    const session = persistedSession();
    await secureAuthStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    const chunkCount = Number(mockMemory.get(`saferadius.auth.${STORAGE_KEY}.count`));
    expect(chunkCount).toBeGreaterThan(1);

    mockClient = makeClient();
    await useAuthStore.getState().init();

    expect(useAuthStore.getState().ready).toBe(true);
    expect(useAuthStore.getState().user?.id).toBe('user-persist');
    expect(useAuthStore.getState().user?.email).toBe('persist@test.local');
  });

  it('starts signed out when nothing is stored', async () => {
    await useAuthStore.getState().init();

    expect(useAuthStore.getState().ready).toBe(true);
    expect(useAuthStore.getState().session).toBeNull();
    expect(useAuthStore.getState().user).toBeNull();
    expect(mockMemory.size).toBe(0);
  });

  it('clears persisted credentials on sign-out', async () => {
    await secureAuthStorage.setItem(STORAGE_KEY, JSON.stringify(persistedSession()));
    mockClient = makeClient();
    await useAuthStore.getState().init();

    global.fetch = jest.fn(async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    await useAuthStore.getState().signOut();

    expect(useAuthStore.getState().user).toBeNull();
    expect(await secureAuthStorage.getItem(STORAGE_KEY)).toBeNull();
    mockClient = makeClient();
    useAuthStore.setState({ ready: false, session: null, user: null });
    await useAuthStore.getState().init();
    expect(useAuthStore.getState().user).toBeNull();
  });

  it('stays signed out when stored credentials are invalid or unavailable', async () => {
    await secureAuthStorage.setItem(STORAGE_KEY, '{');
    mockClient = makeClient();
    await expect(useAuthStore.getState().init()).resolves.toBeUndefined();
    expect(useAuthStore.getState().ready).toBe(true);
    expect(useAuthStore.getState().user).toBeNull();

    mockMemory.clear();
    const secureStore = jest.requireMock('expo-secure-store') as {
      getItemAsync: (key: string) => Promise<string | null>;
    };
    const original = secureStore.getItemAsync;
    secureStore.getItemAsync = async () => {
      throw new Error('keystore unavailable');
    };
    mockClient = makeClient();
    useAuthStore.setState({
      ready: false,
      session: { access_token: 'stale' } as never,
      user: null,
    });
    await expect(useAuthStore.getState().init()).resolves.toBeUndefined();
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().session).toBeNull();
    secureStore.getItemAsync = original;
  });
});
