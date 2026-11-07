import fixture from '@/features/threats/providers/__fixtures__/dataminr-pulse.sample.json';
import {
  mapDataminrFirstAlert,
  mapDataminrPulseAlert,
  mapDataminrUrgencyToSeverity,
  partitionDataminrAlerts,
} from '@/features/threats/intel/mappers/dataminrMapper';

describe('dataminrMapper', () => {
  const origin = { latitude: 41.8781, longitude: -87.6298 };

  it('maps Pulse fixture alerts and drops missing coordinates', () => {
    const { incidents, droppedMissingCoordinates } = partitionDataminrAlerts(
      fixture.alerts,
      origin,
      1609,
    );
    expect(droppedMissingCoordinates).toBe(1);
    expect(incidents.length).toBe(2);
    expect(incidents[0]?.source).toBe('dataminr');
    expect(incidents[0]?.kind).toBe('realtime_intel');
    expect(incidents[0]?.confidence).toBe('medium');
  });

  it('maps urgency to severity', () => {
    expect(mapDataminrUrgencyToSeverity({ urgency: 1 })).toBe(5);
    expect(mapDataminrUrgencyToSeverity({ urgency: 2 })).toBe(4);
    expect(mapDataminrUrgencyToSeverity({ headerLabel: 'Low' })).toBe(2);
  });

  it('filters outside radius', () => {
    const far = mapDataminrPulseAlert(
      {
        alertId: 'x',
        caption: 'far',
        eventTime: Date.now(),
        eventLocation: { coordinates: [42.5, -87.6] },
      },
      origin,
      500,
    );
    expect(far).toBeNull();
  });

  it('maps First Alert via field map', () => {
    const mapped = mapDataminrFirstAlert(
      {
        alertId: 'fa-1',
        caption: 'First Alert sample',
        alertType: { name: 'Assault' },
        eventTime: Date.now(),
        eventLocation: { coordinates: [41.8782, -87.6299] },
      },
      undefined,
      origin,
      1609,
    );
    expect(mapped?.id).toBe('dataminr:fa-1');
  });
});
