export type ThreatCategory = 'violent' | 'property' | 'disorder' | 'other';

export type ThreatConfidence = 'low' | 'medium' | 'high';

export type ThreatSeverity = 1 | 2 | 3 | 4 | 5;

export type ProviderStatus = 'ok' | 'empty' | 'error' | 'unsupported_area';

export type ThreatFreshness = 'fresh' | 'delayed' | 'stale' | 'none' | 'mock';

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
}

export interface ProviderResult {
  providerId: string;
  incidents: ThreatIncident[];
  /** Newest record the source holds for this area (not necessarily nearby after filter). */
  newestRecordAt?: string;
  fetchedAt: string;
  status: ProviderStatus;
  error?: string;
}

export interface ThreatProvider {
  id: string;
  name: string;
  supportsArea(lat: number, lng: number): boolean;
  fetchIncidents(q: {
    lat: number;
    lng: number;
    radiusMeters: number;
    since: Date;
  }): Promise<ProviderResult>;
}

export interface ThreatQueryResult {
  incidents: ThreatIncident[];
  providerResults: ProviderResult[];
  newestIncidentAt?: string;
  fetchedAt: string;
  freshness: ThreatFreshness;
  isOfflineCache?: boolean;
}
