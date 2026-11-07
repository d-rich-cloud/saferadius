import { buildIncidentCardPayload, buildServiceCardPayload } from '@/features/chat/cardPayloads';
import type { EmergencyService } from '@/types/services';
import type { ThreatIncident } from '@/types/threat';

const incident: ThreatIncident = {
  id: 'official:1',
  type: 'Robbery',
  category: 'violent',
  severity: 4,
  description: 'desc',
  latitude: 41.88,
  longitude: -87.63,
  occurredAt: '2026-11-07T10:00:00Z',
  source: 'socrata-chicago',
  confidence: 'high',
  kind: 'team',
  distanceMeters: 120,
};

const service: EmergencyService = {
  id: 'osm:1',
  type: 'hospital',
  name: 'General Hospital',
  latitude: 41.89,
  longitude: -87.62,
  distanceMeters: 800,
  source: 'osm',
  address: '1 Main St',
};

describe('card payloads', () => {
  it('keeps team reports labelled unverified', () => {
    const payload = buildIncidentCardPayload(incident);
    expect(payload.verificationLabel).toBe('Team report — unverified');
    expect(payload.kind).toBe('team');
  });

  it('only sets ER when confirmed on services', () => {
    const without = buildServiceCardPayload(service, '© OpenStreetMap contributors');
    expect(without.hasEmergencyDept).toBeUndefined();

    const withEr = buildServiceCardPayload({ ...service, hasEmergencyDept: true }, 'Google');
    expect(withEr.hasEmergencyDept).toBe(true);
    expect(withEr.attribution).toBe('Google');
  });
});
