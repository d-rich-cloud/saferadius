import { formatAsOfDate } from '@/utils/time';

export const BOSTON_OPEN_DATA_SOURCE = 'boston-open-data';

type DatedIncident = {
  source: string;
  occurredAt: string;
};

type DatedSource = {
  providerId: string;
  newestRecordAt?: string;
};

/**
 * Boston CKAN rows that can be drawn on the map often lag weeks behind
 * ungeocoded reports. Surface the newest geocoded date the UI actually has.
 */
export function bostonMapDataAsOfNote(
  incidents: DatedIncident[],
  sourceFreshness: DatedSource[] = [],
): string | null {
  const fromIncidents = newestIso(
    incidents.filter((row) => row.source === BOSTON_OPEN_DATA_SOURCE).map((row) => row.occurredAt),
  );
  const fromSource = sourceFreshness.find(
    (row) => row.providerId === BOSTON_OPEN_DATA_SOURCE,
  )?.newestRecordAt;
  const newest = newestIso([fromIncidents, fromSource].filter((value): value is string => !!value));
  if (!newest) return null;
  const date = formatAsOfDate(newest);
  return date ? `Boston map data as of ${date}` : null;
}

export function bostonIncidentAsOfNote(incident: DatedIncident): string | null {
  if (incident.source !== BOSTON_OPEN_DATA_SOURCE) return null;
  const date = formatAsOfDate(incident.occurredAt);
  return date ? `Boston map data as of ${date}` : null;
}

function newestIso(values: string[]): string | undefined {
  let newest: string | undefined;
  for (const value of values) {
    if (!newest || value > newest) newest = value;
  }
  return newest;
}
