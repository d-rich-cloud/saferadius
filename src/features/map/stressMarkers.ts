import type { ThreatIncident } from '@/types/threat';

/** Deterministic ~300 markers around an origin for map FPS stress tests. */
export function buildStressIncidents(
  origin: { latitude: number; longitude: number },
  count = 300,
): ThreatIncident[] {
  const kinds: ThreatIncident['kind'][] = ['official', 'realtime_intel', 'team'];
  const out: ThreatIncident[] = [];
  for (let i = 0; i < count; i++) {
    const ring = Math.floor(i / 36);
    const angle = ((i % 36) / 36) * Math.PI * 2;
    const distDeg = 0.0015 * (ring + 1);
    const kind = kinds[i % 3]!;
    out.push({
      id: `stress:${i}`,
      type: kind === 'team' ? 'team-note' : 'incident',
      category: 'other',
      severity: ((i % 5) + 1) as 1 | 2 | 3 | 4 | 5,
      description: `Stress marker ${i}`,
      latitude: origin.latitude + Math.cos(angle) * distDeg,
      longitude: origin.longitude + Math.sin(angle) * distDeg,
      occurredAt: new Date().toISOString(),
      source: 'stress',
      confidence: 'low',
      kind,
      distanceMeters: ring * 80,
    });
  }
  return out;
}
