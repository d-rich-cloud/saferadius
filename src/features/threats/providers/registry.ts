import { env } from '@/lib/env';
import type { ThreatProvider } from '@/types/threat';

import { createMockProvider } from '@/features/threats/providers/mockProvider';
import { createAllSocrataProviders } from '@/features/threats/providers/socrataProvider';
import { createSpotCrimeProvider } from '@/features/threats/providers/spotCrimeProvider';

export type ProviderRegistryOptions = {
  fetchImpl?: typeof fetch;
  spotCrimeKey?: string | undefined;
  useMockThreats?: boolean | undefined;
  isDev?: boolean;
};

/**
 * Build the provider list. Mock is included when:
 * - EXPO_PUBLIC_USE_MOCK_THREATS=true, or
 * - (default) in development when no real provider supports the area (decided at query time).
 */
export function createProviderRegistry(options: ProviderRegistryOptions = {}): ThreatProvider[] {
  const fetchImpl = options.fetchImpl ?? fetch;
  const providers: ThreatProvider[] = [
    ...createAllSocrataProviders(fetchImpl),
    createSpotCrimeProvider(fetchImpl, options.spotCrimeKey ?? env.spotCrimeApiKey),
  ];

  const mockForced =
    options.useMockThreats === true ||
    (options.useMockThreats === undefined && env.useMockThreats === true);

  if (mockForced) {
    providers.push(createMockProvider());
  }

  return providers;
}

export function getProvidersForArea(
  lat: number,
  lng: number,
  providers: ThreatProvider[] = createProviderRegistry(),
): ThreatProvider[] {
  return providers.filter((provider) => provider.supportsArea(lat, lng));
}

/**
 * If no real (non-mock) provider covers the area and we're in dev with default mock
 * policy, ensure the mock provider is available for the query.
 */
export function resolveProvidersForQuery(
  lat: number,
  lng: number,
  options: ProviderRegistryOptions = {},
): ThreatProvider[] {
  const isDev = options.isDev ?? (typeof __DEV__ !== 'undefined' ? __DEV__ : false);
  const registry = createProviderRegistry({
    ...options,
    // Defer auto-mock until we know coverage.
    useMockThreats: options.useMockThreats === true ? true : false,
  });

  const supporting = getProvidersForArea(lat, lng, registry);
  const hasReal = supporting.some((provider) => provider.id !== 'mock');

  const mockEnabled =
    options.useMockThreats === true ||
    env.useMockThreats === true ||
    (options.useMockThreats !== false && env.useMockThreats !== false && isDev && !hasReal);

  if (mockEnabled && !supporting.some((provider) => provider.id === 'mock')) {
    return [...supporting, createMockProvider()];
  }

  if (!mockEnabled) {
    return supporting.filter((provider) => provider.id !== 'mock');
  }

  return supporting;
}
