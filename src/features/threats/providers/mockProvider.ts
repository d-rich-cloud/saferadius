import type { ThreatIncident, ThreatProvider } from '@/types/threat';
import { toIso } from '@/utils/time';

type MockSeed = {
  type: string;
  category: ThreatIncident['category'];
  severity: ThreatIncident['severity'];
  hoursAgo: number;
  bearingDeg: number;
  distanceFraction: number;
};

const MOCK_SEEDS: readonly MockSeed[] = [
  {
    type: 'ASSAULT',
    category: 'violent',
    severity: 4,
    hoursAgo: 2,
    bearingDeg: 20,
    distanceFraction: 0.25,
  },
  {
    type: 'ROBBERY',
    category: 'violent',
    severity: 4,
    hoursAgo: 5,
    bearingDeg: 55,
    distanceFraction: 0.4,
  },
  {
    type: 'THEFT',
    category: 'property',
    severity: 2,
    hoursAgo: 8,
    bearingDeg: 90,
    distanceFraction: 0.55,
  },
  {
    type: 'BURGLARY',
    category: 'property',
    severity: 3,
    hoursAgo: 12,
    bearingDeg: 130,
    distanceFraction: 0.35,
  },
  {
    type: 'MOTOR VEHICLE THEFT',
    category: 'property',
    severity: 3,
    hoursAgo: 15,
    bearingDeg: 170,
    distanceFraction: 0.7,
  },
  {
    type: 'DISTURBANCE',
    category: 'disorder',
    severity: 2,
    hoursAgo: 1,
    bearingDeg: 210,
    distanceFraction: 0.2,
  },
  {
    type: 'NOISE',
    category: 'disorder',
    severity: 1,
    hoursAgo: 3,
    bearingDeg: 250,
    distanceFraction: 0.45,
  },
  {
    type: 'VANDALISM',
    category: 'property',
    severity: 2,
    hoursAgo: 18,
    bearingDeg: 300,
    distanceFraction: 0.6,
  },
  {
    type: 'SHOOTING',
    category: 'violent',
    severity: 5,
    hoursAgo: 22,
    bearingDeg: 330,
    distanceFraction: 0.8,
  },
  {
    type: 'HARASSMENT',
    category: 'disorder',
    severity: 2,
    hoursAgo: 28,
    bearingDeg: 15,
    distanceFraction: 0.5,
  },
  {
    type: 'THEFT',
    category: 'property',
    severity: 2,
    hoursAgo: 33,
    bearingDeg: 75,
    distanceFraction: 0.3,
  },
  {
    type: 'ASSAULT',
    category: 'violent',
    severity: 4,
    hoursAgo: 36,
    bearingDeg: 145,
    distanceFraction: 0.65,
  },
  {
    type: 'OTHER',
    category: 'other',
    severity: 1,
    hoursAgo: 40,
    bearingDeg: 200,
    distanceFraction: 0.15,
  },
  {
    type: 'BURGLARY',
    category: 'property',
    severity: 3,
    hoursAgo: 44,
    bearingDeg: 265,
    distanceFraction: 0.75,
  },
  {
    type: 'ROBBERY',
    category: 'violent',
    severity: 4,
    hoursAgo: 46,
    bearingDeg: 310,
    distanceFraction: 0.42,
  },
  {
    type: 'THEFT',
    category: 'property',
    severity: 2,
    hoursAgo: 10,
    bearingDeg: 40,
    distanceFraction: 0.9,
  },
  {
    type: 'DISTURBANCE',
    category: 'disorder',
    severity: 2,
    hoursAgo: 6,
    bearingDeg: 100,
    distanceFraction: 0.12,
  },
  {
    type: 'ARSON',
    category: 'property',
    severity: 3,
    hoursAgo: 26,
    bearingDeg: 180,
    distanceFraction: 0.48,
  },
  {
    type: 'BATTERY',
    category: 'violent',
    severity: 4,
    hoursAgo: 14,
    bearingDeg: 220,
    distanceFraction: 0.33,
  },
  {
    type: 'FRAUD',
    category: 'property',
    severity: 2,
    hoursAgo: 38,
    bearingDeg: 280,
    distanceFraction: 0.58,
  },
];

/**
 * Offline-friendly mock incidents. Always tagged `source: 'mock'`.
 * Count varies 15–40 based on a stable location hash.
 */
export function createMockProvider(): ThreatProvider {
  return {
    id: 'mock',
    name: 'Mock Threats (dev)',
    kind: 'official',
    supportsArea() {
      return true;
    },
    async fetchIncidents({ lat, lng, radiusMeters }) {
      const fetchedAt = toIso(new Date());
      const count = 15 + (stableHash(lat, lng) % 26); // 15–40
      const now = Date.now();

      const incidents: ThreatIncident[] = [];
      for (let i = 0; i < count; i += 1) {
        const seed = MOCK_SEEDS[i % MOCK_SEEDS.length]!;
        const ring = Math.floor(i / MOCK_SEEDS.length);
        const distanceMeters = Math.min(
          radiusMeters * Math.min(0.95, seed.distanceFraction + ring * 0.05),
          Math.max(radiusMeters - 1, 1),
        );
        const bearing = seed.bearingDeg + i * 17;
        const { latitude, longitude } = offsetPoint(lat, lng, distanceMeters, bearing);
        const occurred = new Date(now - seed.hoursAgo * 3_600_000 - i * 60_000);

        incidents.push({
          id: `mock:${stableHash(lat, lng)}-${i}`,
          type: seed.type,
          category: seed.category,
          severity: seed.severity,
          description: `[MOCK] ${seed.type} near simulated location`,
          latitude,
          longitude,
          occurredAt: occurred.toISOString(),
          reportedAt: occurred.toISOString(),
          source: 'mock',
          confidence: 'low',
          kind: 'official',
        });
      }

      const newestRecordAt = incidents.reduce(
        (newest, item) => (item.occurredAt > newest ? item.occurredAt : newest),
        incidents[0]!.occurredAt,
      );

      return {
        providerId: 'mock',
        incidents,
        newestRecordAt,
        fetchedAt,
        status: 'ok',
      };
    },
  };
}

function offsetPoint(
  lat: number,
  lng: number,
  distanceMeters: number,
  bearingDeg: number,
): { latitude: number; longitude: number } {
  const bearing = (bearingDeg * Math.PI) / 180;
  const north = Math.cos(bearing) * distanceMeters;
  const east = Math.sin(bearing) * distanceMeters;
  const latitude = lat + north / 111_320;
  const longitude = lng + east / (111_320 * Math.max(Math.cos((lat * Math.PI) / 180), 0.2));
  return { latitude, longitude };
}

function stableHash(lat: number, lng: number): number {
  const raw = Math.abs(Math.sin(lat * 12.9898 + lng * 78.233) * 43758.5453);
  return Math.floor((raw % 1) * 10_000);
}
