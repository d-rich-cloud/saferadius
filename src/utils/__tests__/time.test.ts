import { formatTimeAgo, hoursSince } from '@/utils/time';

describe('formatTimeAgo', () => {
  const now = new Date('2026-11-07T15:00:00.000Z');

  it('formats minutes, hours, and days', () => {
    expect(formatTimeAgo('2026-11-07T14:50:00.000Z', now)).toBe('10m ago');
    expect(formatTimeAgo('2026-11-07T12:00:00.000Z', now)).toBe('3h ago');
    expect(formatTimeAgo('2026-11-05T15:00:00.000Z', now)).toBe('2d ago');
  });
});

describe('hoursSince', () => {
  it('returns elapsed hours', () => {
    const now = new Date('2026-11-07T12:00:00.000Z');
    expect(hoursSince('2026-11-07T06:00:00.000Z', now)).toBe(6);
  });
});
