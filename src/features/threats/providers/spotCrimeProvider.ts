import { env } from '@/lib/env';
import type { ProviderResult, ThreatIncident, ThreatProvider } from '@/types/threat';
import { categorizeOffense } from '@/utils/categorize';
import { metersToDegreeRadius } from '@/utils/geo';
import { toIso } from '@/utils/time';

/**
 * SpotCrime API provider.
 *
 * Docs verified 2026-11-07:
 * - Endpoint: GET https://api.spotcrime.com/crimes.json
 * - Auth: `key` query param (docs warn: never embed in client-side code; keys are
 *   bound to registered static IPs on every plan).
 * - Radius is decimal degrees (not meters): 1 mile ≈ 0.01448°.
 * - Terms: paid API; AI/LLM use restricted; static IP required.
 *
 * Without EXPO_PUBLIC_SPOTCRIME_KEY, supportsArea() is false and the provider is skipped.
 */
export function createSpotCrimeProvider(
  fetchImpl: typeof fetch = fetch,
  apiKey: string | undefined = env.spotCrimeApiKey,
): ThreatProvider {
  const key = apiKey?.trim() || undefined;

  return {
    id: 'spotcrime',
    name: 'SpotCrime',
    supportsArea() {
      return Boolean(key);
    },
    async fetchIncidents({ lat, lng, radiusMeters, since }) {
      const fetchedAt = toIso(new Date());

      if (!key) {
        return {
          providerId: 'spotcrime',
          incidents: [],
          fetchedAt,
          status: 'unsupported_area',
        };
      }

      try {
        const params = new URLSearchParams({
          lat: String(lat),
          lon: String(lng),
          radius: String(metersToDegreeRadius(radiusMeters)),
          key,
          since: since.toISOString().slice(0, 10),
          max_records: '200',
          sort_by: 'date',
          sort_order: 'DESC',
        });

        const response = await fetchImpl(
          `https://api.spotcrime.com/crimes.json?${params.toString()}`,
          { headers: { Accept: 'application/json' } },
        );

        if (!response.ok) {
          return {
            providerId: 'spotcrime',
            incidents: [],
            fetchedAt,
            status: 'error',
            error: `HTTP ${response.status}`,
          };
        }

        const payload = (await response.json()) as {
          crimes?: SpotCrimeCrime[];
          errors?: string[];
        };

        if (payload.errors?.length) {
          return {
            providerId: 'spotcrime',
            incidents: [],
            fetchedAt,
            status: 'error',
            error: payload.errors.join('; '),
          };
        }

        const crimes = Array.isArray(payload.crimes) ? payload.crimes : [];
        const incidents = crimes
          .map(mapSpotCrimeCrime)
          .filter((item): item is ThreatIncident => item !== null);

        const newestRecordAt =
          incidents.length > 0
            ? incidents.reduce(
                (newest, item) => (item.occurredAt > newest ? item.occurredAt : newest),
                incidents[0]!.occurredAt,
              )
            : undefined;

        return {
          providerId: 'spotcrime',
          incidents,
          newestRecordAt,
          fetchedAt,
          status: incidents.length === 0 ? 'empty' : 'ok',
        } satisfies ProviderResult;
      } catch (error) {
        return {
          providerId: 'spotcrime',
          incidents: [],
          fetchedAt,
          status: 'error',
          error: error instanceof Error ? error.message : 'Unknown fetch error',
        };
      }
    },
  };
}

export type SpotCrimeCrime = {
  cdid: number | string;
  type: string;
  date: string;
  address?: string;
  link?: string;
  lat: number;
  lon: number;
};

export function mapSpotCrimeCrime(crime: SpotCrimeCrime): ThreatIncident | null {
  if (
    crime.cdid === undefined ||
    crime.cdid === null ||
    !crime.type ||
    !crime.date ||
    typeof crime.lat !== 'number' ||
    typeof crime.lon !== 'number'
  ) {
    return null;
  }

  const occurredAt = parseSpotCrimeDate(crime.date);
  if (!occurredAt) {
    return null;
  }

  const { category, severity } = categorizeOffense(crime.type);

  return {
    id: `spotcrime:${crime.cdid}`,
    type: crime.type,
    category,
    severity,
    description: crime.address ? `${crime.type} — ${crime.address}` : crime.type,
    latitude: crime.lat,
    longitude: crime.lon,
    occurredAt,
    source: 'spotcrime',
    sourceUrl: crime.link,
    confidence: 'medium',
  };
}

/** SpotCrime dates are local-time `MM/DD/YY HH:MM AM/PM` without a timezone suffix. */
export function parseSpotCrimeDate(value: string): string | null {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{2})\s+(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(value.trim());
  if (!match) {
    return null;
  }

  const month = Number(match[1]);
  const day = Number(match[2]);
  let year = Number(match[3]);
  year += year >= 70 ? 1900 : 2000;

  let hour = Number(match[4]);
  const minute = Number(match[5]);
  const meridiem = match[6]!.toUpperCase();

  if (meridiem === 'PM' && hour < 12) {
    hour += 12;
  }
  if (meridiem === 'AM' && hour === 12) {
    hour = 0;
  }

  // Interpret as UTC wall-clock for stable sorting; SpotCrime omits timezone.
  const iso = new Date(Date.UTC(year, month - 1, day, hour, minute, 0)).toISOString();
  return iso;
}
