export type ThreatCategory = 'violent' | 'property' | 'disorder' | 'other';

export type ThreatConfidence = 'low' | 'medium' | 'high';

export type ThreatSeverity = 1 | 2 | 3 | 4 | 5;

export type ProviderStatus = 'ok' | 'empty' | 'error' | 'unsupported_area';

export type ThreatFreshness = 'fresh' | 'delayed' | 'stale' | 'none' | 'mock';

/** Visual / aggregation kind for Milestone 3B source styling. */
export type ThreatSourceKind = 'official' | 'realtime_intel' | 'team';

export interface ThreatIncident {
  /** Stable id: `${source}:${sourceId}` */
  id: string;
  /** Original label, e.g. "ROBBERY" */
  type: string;
  category: ThreatCategory;
  severity: ThreatSeverity;
  description: string;
  latitude: number;
  longitude: number;
  /** ISO-8601 */
  occurredAt: string;
  /** ISO-8601 */
  reportedAt?: string;
  /** Provider id */
  source: string;
  sourceUrl?: string;
  confidence: ThreatConfidence;
  distanceMeters?: number;
  /** Source kind for styling / dedupe rules */
  kind: ThreatSourceKind;
}

export interface ProviderResult {
  providerId: string;
  incidents: ThreatIncident[];
  /** Newest record the source holds for this area (not necessarily nearby after filter). */
  newestRecordAt?: string;
  fetchedAt: string;
  status: ProviderStatus;
  error?: string;
  /** Alerts dropped because they had no usable coordinates (Dataminr transparency). */
  droppedMissingCoordinates?: number;
}

export interface ThreatProvider {
  id: string;
  name: string;
  kind: ThreatSourceKind;
  supportsArea(lat: number, lng: number): boolean;
  fetchIncidents(q: {
    lat: number;
    lng: number;
    radiusMeters: number;
    since: Date;
  }): Promise<ProviderResult>;
}

export type KindCounts = Record<ThreatSourceKind, number>;

export interface SourceFreshnessRow {
  providerId: string;
  displayName: string;
  kind: ThreatSourceKind;
  newestRecordAt?: string;
  status: ProviderStatus;
  error?: string;
}

export interface ThreatQueryResult {
  incidents: ThreatIncident[];
  providerResults: ProviderResult[];
  newestIncidentAt?: string;
  fetchedAt: string;
  freshness: ThreatFreshness;
  isOfflineCache?: boolean;
  kindCounts: KindCounts;
  sourceFreshness: SourceFreshnessRow[];
}

export type SourceConnectionStatus =
  'connected' | 'not_configured' | 'error' | 'disabled' | 'unsupported';

export interface IntelSourceMeta {
  id: string;
  displayName: string;
  kind: ThreatSourceKind;
  requiresCredentials: boolean;
  configured: boolean;
  enabledByUser: boolean;
  description: string;
  typicalFreshness: string;
  status: SourceConnectionStatus;
  lastSuccessAt?: string;
}
