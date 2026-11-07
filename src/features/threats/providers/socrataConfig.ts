import type { BoundingBox } from '@/utils/geo';

export type SocrataGeoMode = 'within_circle' | 'bbox';

export type SocrataFieldMap = {
  id: string;
  offense: string;
  /** Optional secondary description field */
  description?: string;
  date: string;
  /** Optional time-of-day field (NYC cmplnt_fr_tm) merged into occurredAt */
  time?: string;
  reportedAt?: string;
  latitude: string;
  longitude: string;
  /** Location/Point column used by within_circle (Chicago `location`, NYC `lat_lon`) */
  location?: string;
};

export type SocrataCityConfig = {
  id: string;
  name: string;
  domain: string;
  datasetId: string;
  fields: SocrataFieldMap;
  geoMode: SocrataGeoMode;
  boundingBox: BoundingBox;
  sourceUrlBase: string;
  /**
   * Documented / observed lag notes (not enforced).
   * Verified against live portal metadata and sample pulls on 2026-11-07.
   */
  knownDataLag: string;
  confidence: 'low' | 'medium' | 'high';
};

/**
 * Verified city configs (dataset ids + fields checked against live SODA endpoints).
 *
 * Chicago: https://data.cityofchicago.org/resource/ijzp-q8t2.json
 * NYC:     https://data.cityofnewyork.us/resource/5uac-w243.json
 * LA:      https://data.lacity.org/resource/k7nn-b2ep.json (NIBRS; legacy 2nrs-mtv8 no longer updates)
 */
export const SOCRATA_CITY_CONFIGS: readonly SocrataCityConfig[] = [
  {
    id: 'socrata-chicago',
    name: 'Chicago Open Data (Crimes)',
    domain: 'data.cityofchicago.org',
    datasetId: 'ijzp-q8t2',
    fields: {
      id: 'id',
      offense: 'primary_type',
      description: 'description',
      date: 'date',
      reportedAt: 'updated_on',
      latitude: 'latitude',
      longitude: 'longitude',
      location: 'location',
    },
    geoMode: 'within_circle',
    boundingBox: {
      minLat: 41.64,
      maxLat: 42.03,
      minLng: -87.94,
      maxLng: -87.52,
    },
    sourceUrlBase: 'https://data.cityofchicago.org/resource/ijzp-q8t2',
    knownDataLag:
      'Portal docs: refreshed daily with about a 7-day lag. Live sample on 2026-11-07: newest date field ~2026-10-30 (~8 days).',
    confidence: 'high',
  },
  {
    id: 'socrata-nyc',
    name: 'NYC Open Data (NYPD Complaints YTD)',
    domain: 'data.cityofnewyork.us',
    datasetId: '5uac-w243',
    fields: {
      id: 'cmplnt_num',
      offense: 'ofns_desc',
      description: 'pd_desc',
      date: 'cmplnt_fr_dt',
      time: 'cmplnt_fr_tm',
      reportedAt: 'rpt_dt',
      latitude: 'latitude',
      longitude: 'longitude',
      location: 'lat_lon',
    },
    geoMode: 'within_circle',
    boundingBox: {
      minLat: 40.49,
      maxLat: 40.92,
      minLng: -74.26,
      maxLng: -73.7,
    },
    sourceUrlBase: 'https://data.cityofnewyork.us/resource/5uac-w243',
    knownDataLag:
      'Current YTD complaints; historically lags to completed reporting periods. Live sample on 2026-11-07: newest cmplnt_fr_dt ~2026-09-30 (~5+ weeks).',
    confidence: 'medium',
  },
  {
    id: 'socrata-la',
    name: 'Los Angeles Open Data (LAPD NIBRS Offenses)',
    domain: 'data.lacity.org',
    datasetId: 'k7nn-b2ep',
    fields: {
      id: 'uniquenibrno',
      offense: 'nibr_description',
      description: 'premis_desc',
      date: 'date_occ',
      reportedAt: 'date_rptd',
      latitude: 'hndrdth_lat',
      longitude: 'hndrdth_lon',
    },
    // Dataset has numeric lat/lon only (no Location/Point column) — within_circle unavailable.
    geoMode: 'bbox',
    boundingBox: {
      minLat: 33.7,
      maxLat: 34.34,
      minLng: -118.67,
      maxLng: -118.15,
    },
    sourceUrlBase: 'https://data.lacity.org/resource/k7nn-b2ep',
    knownDataLag:
      'NIBRS feed refreshed about bi-weekly (portal notice). Live sample on 2026-11-07: newest date_occ ~2026-10-16 (~3 weeks). Legacy dataset 2nrs-mtv8 is discontinued.',
    confidence: 'medium',
  },
] as const;
