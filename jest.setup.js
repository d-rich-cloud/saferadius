jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('expo-linking', () => ({
  createURL: (path, opts) => {
    const params = opts?.queryParams
      ? `?${new URLSearchParams(
          Object.entries(opts.queryParams).map(([k, v]) => [k, String(v)]),
        ).toString()}`
      : '';
    return `saferadius://${path}${params}`;
  },
  getInitialURL: async () => null,
  addEventListener: () => ({ remove: () => undefined }),
  parse: (url) => {
    try {
      const normalized = String(url).replace(/^([^:]+):\/\//, 'https://');
      const u = new URL(normalized);
      const path = u.pathname.replace(/^\//, '') || u.hostname;
      const queryParams = Object.fromEntries(u.searchParams.entries());
      return { path, hostname: u.hostname, queryParams };
    } catch {
      return { path: null, hostname: null, queryParams: {} };
    }
  },
}));
