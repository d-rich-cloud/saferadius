export type ThreatCategory = 'violent' | 'property' | 'disorder' | 'other';
export type ThreatConfidence = 'low' | 'medium' | 'high';
export type ThreatSeverity = 1 | 2 | 3 | 4 | 5;
export type ProviderStatus = 'ok' | 'empty' | 'error' | 'unsupported_area';
export type ThreatSourceKind = 'official' | 'realtime_intel' | 'team';

export interface ThreatIncident {
  id: string;
  type: string;
  category: ThreatCategory;
  severity: ThreatSeverity;
  description: string;
  latitude: number;
  longitude: number;
  occurredAt: string;
  reportedAt?: string;
  source: string;
  sourceUrl?: string;
  confidence: ThreatConfidence;
  distanceMeters?: number;
  kind: ThreatSourceKind;
}

export interface ProviderResult {
  providerId: string;
  incidents: ThreatIncident[];
  newestRecordAt?: string;
  fetchedAt: string;
  status: ProviderStatus;
  error?: string;
  droppedMissingCoordinates?: number;
}

export type ProxyQuery = {
  lat: number;
  lng: number;
  radiusMeters: number;
  since: string;
};
