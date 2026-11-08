jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('expo-linking', () => ({
  createURL: () => 'saferadius://auth/callback',
  getInitialURL: async () => null,
  addEventListener: () => ({ remove: () => undefined }),
  parse: () => ({ path: null, queryParams: {} }),
}));
