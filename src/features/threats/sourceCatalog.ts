import type { IntelSourceId } from '@/store/intelSourcesStore';
import type { ThreatSourceKind } from '@/types/threat';

export type SourceCatalogEntry = {
  id: IntelSourceId;
  displayName: string;
  kind: ThreatSourceKind;
  requiresCredentials: boolean;
  description: string;
  typicalFreshness: string;
};

export const SOURCE_CATALOG: readonly SourceCatalogEntry[] = [
  {
    id: 'dataminr',
    displayName: 'Dataminr',
    kind: 'realtime_intel',
    requiresCredentials: true,
    description:
      'Primary real-time intel from Dataminr Pulse or First Alert via intel-proxy. Configure Edge secrets only (see docs/DATAMINR_SETUP.md); free sources keep working without keys.',
    typicalFreshness: 'Seconds to a few minutes when connected',
  },
  {
    id: 'citizen',
    displayName: 'Citizen Enterprise',
    kind: 'realtime_intel',
    requiresCredentials: true,
    description: 'Enterprise incident feed (dormant until credentials + field map are set).',
    typicalFreshness: 'Near real-time when connected',
  },
  {
    id: 'crimeometer',
    displayName: 'Crimeometer',
    kind: 'official',
    requiresCredentials: true,
    description: 'Paid aggregated crime incidents by location (cached 15 minutes server-side).',
    typicalFreshness: 'Hours; depends on underlying agency feeds',
  },
  {
    id: 'spotcrime',
    displayName: 'SpotCrime',
    kind: 'official',
    requiresCredentials: true,
    description: 'Aggregated crime reports via server proxy (static IP + paid key).',
    typicalFreshness: 'Minutes to hours',
  },
  {
    id: 'socrata-chicago',
    displayName: 'Chicago Open Data',
    kind: 'official',
    requiresCredentials: false,
    description: 'CPD crimes via Socrata (ijzp-q8t2).',
    typicalFreshness: '~7–8 day lag typical',
  },
  {
    id: 'socrata-nyc',
    displayName: 'NYC Open Data',
    kind: 'official',
    requiresCredentials: false,
    description: 'NYPD complaints YTD via Socrata (5uac-w243).',
    typicalFreshness: 'Often weeks behind',
  },
  {
    id: 'socrata-la',
    displayName: 'Los Angeles Open Data',
    kind: 'official',
    requiresCredentials: false,
    description: 'LAPD NIBRS offenses via Socrata (k7nn-b2ep).',
    typicalFreshness: 'About bi-weekly',
  },
  {
    id: 'boston-open-data',
    displayName: 'Boston Open Data',
    kind: 'official',
    requiresCredentials: false,
    description:
      'BPD crime incidents via Analyze Boston CKAN (2023–Present resource). No API key required.',
    typicalFreshness: 'Geocoded rows often weeks behind; ungeocoded feed newer',
  },
  {
    id: 'team',
    displayName: 'Team Reports',
    kind: 'team',
    requiresCredentials: false,
    description: 'Your team’s unverified field reports (live via Realtime).',
    typicalFreshness: 'Immediate',
  },
  {
    id: 'mock',
    displayName: 'Mock threats',
    kind: 'official',
    requiresCredentials: false,
    description: 'Synthetic offline incidents for UI testing.',
    typicalFreshness: 'Synthetic (last 48h)',
  },
] as const;
