import { allowMockThreats } from '@/lib/appEnv';
import { env } from '@/lib/env';
import type { ThreatProvider } from '@/types/threat';

import { createProxyThreatProvider } from '@/features/threats/intel/proxyClient';
import { createBostonProvider } from '@/features/threats/providers/bostonProvider';
import { createMockProvider } from '@/features/threats/providers/mockProvider';
import { createAllSocrataProviders } from '@/features/threats/providers/socrataProvider';
import { createTeamReportsProvider } from '@/features/threats/providers/teamReportsProvider';
import { useIntelSourcesStore, type IntelSourceId } from '@/store/intelSourcesStore';

export type ProviderRegistryOptions = {
  fetchImpl?: typeof fetch;
  useMockThreats?: boolean | undefined;
  isDev?: boolean;
  teamId?: string | null;
  enabledIds?: Partial<Record<IntelSourceId, boolean>>;
};

export function createProviderRegistry(options: ProviderRegistryOptions = {}): ThreatProvider[] {
  const fetchImpl = options.fetchImpl ?? fetch;
  const providers: ThreatProvider[] = [
    ...createAllSocrataProviders(fetchImpl),
    createBostonProvider(undefined, fetchImpl),
    createProxyThreatProvider('dataminr', 'Dataminr', 'realtime_intel'),
    createProxyThreatProvider('citizen', 'Citizen Enterprise', 'realtime_intel'),
    createProxyThreatProvider('crimeometer', 'Crimeometer', 'official'),
    createProxyThreatProvider('spotcrime', 'SpotCrime', 'official'),
    createTeamReportsProvider({ teamId: options.teamId ?? null }),
  ];

  const useMock =
    options.useMockThreats === true ||
    (options.useMockThreats !== false && allowMockThreats() && env.useMockThreats === true);
  if (useMock) {
    providers.push(createMockProvider());
  }

  return providers;
}

export function getProvidersForArea(
  lat: number,
  lng: number,
  providers: ThreatProvider[],
): ThreatProvider[] {
  return providers.filter((provider) => provider.supportsArea(lat, lng));
}

export function resolveProvidersForQuery(
  lat: number,
  lng: number,
  options: ProviderRegistryOptions = {},
): ThreatProvider[] {
  const isDev = options.isDev ?? (typeof __DEV__ !== 'undefined' ? __DEV__ : false);

  let enabled = options.enabledIds;
  if (!enabled) {
    try {
      enabled = useIntelSourcesStore.getState().enabled;
    } catch {
      enabled = undefined;
    }
  }

  const registry = createProviderRegistry({
    ...options,
    // Defer auto-mock until coverage is known.
    useMockThreats: options.useMockThreats === true ? true : false,
  });

  let supporting = getProvidersForArea(lat, lng, registry).filter((provider) => {
    const id = provider.id as IntelSourceId;
    if (enabled && enabled[id] === false) return false;
    return true;
  });

  const hasNonMock = supporting.some((provider) => provider.id !== 'mock');
  const mockEnabled =
    options.useMockThreats === true ||
    env.useMockThreats === true ||
    (options.useMockThreats !== false && env.useMockThreats !== false && isDev && !hasNonMock);

  if (mockEnabled && !supporting.some((provider) => provider.id === 'mock')) {
    supporting = [...supporting, createMockProvider()];
  }

  if (!mockEnabled) {
    supporting = supporting.filter((provider) => provider.id !== 'mock');
  }

  return supporting;
}
