export type EmergencyServiceType = 'hospital' | 'police' | 'fire' | 'urgent_care';

export interface EmergencyService {
  id: string;
  type: EmergencyServiceType;
  name: string;
  latitude: number;
  longitude: number;
  address?: string;
  phone?: string;
  /** Only when confirmed by source data (OSM emergency=yes or Google ER indicator). */
  hasEmergencyDept?: boolean;
  openNow?: boolean;
  distanceMeters: number;
  source: 'google' | 'osm';
}

export type PlacesProviderStatus = 'google' | 'osm' | 'not_configured' | 'error';
