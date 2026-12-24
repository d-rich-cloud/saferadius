import type { BoundingBox } from '@/utils/geo';

/**
 * Boston Crime Incident Reports via Analyze Boston (CKAN datastore).
 *
 * Dataset: Crime Incident Reports (August 2015 - To Date) (Source: New System)
 * Portal: https://data.boston.gov/dataset/crime-incident-reports-august-2015-to-date-source-new-system
 * Active resource (2023–Present): b973d8cb-eeb2-4e7e-99da-c92938efc9c0
 *
 * Verified 2026-12-22 against datastore_search / datastore_search_sql:
 * - Coordinates are text fields `Lat` / `Long` (and optional `Location`).
 * - Incident timestamp is `OCCURRED_ON_DATE` (timestamptz text).
 * - Rows without coordinates appear within ~3 days; map-usable geocoded rows
 *   lag further (newest with Lat/Long ≈ 2026-10-28 on that check, ~55 days).
 */
export const BOSTON_CKAN_CONFIG = {
  id: 'boston-open-data' as const,
  name: 'Boston Open Data (Crime Incidents)',
  domain: 'data.boston.gov',
  /** CKAN package name (human / docs). */
  packageName: 'crime-incident-reports-august-2015-to-date-source-new-system',
  /** Current rolling resource (2023 to Present). */
  resourceId: 'b973d8cb-eeb2-4e7e-99da-c92938efc9c0',
  boundingBox: {
    minLat: 42.22,
    maxLat: 42.41,
    minLng: -71.2,
    maxLng: -70.92,
  } satisfies BoundingBox,
  sourceUrlBase:
    'https://data.boston.gov/dataset/crime-incident-reports-august-2015-to-date-source-new-system',
  knownDataLag:
    'Analyze Boston CKAN; resource last_modified often daily. Live sample 2026-12-22: newest OCCURRED_ON_DATE overall ~3 days behind; newest geocoded (Lat/Long present) ~55 days behind.',
  confidence: 'medium' as const,
};

export type BostonCkanConfig = typeof BOSTON_CKAN_CONFIG;
