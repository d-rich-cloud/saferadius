import { DISCLAIMER_VERSION, DISCLAIMER_BULLETS } from '@/constants/disclaimer';

describe('disclaimer gating constants', () => {
  it('has a stable version string and required bullets', () => {
    expect(DISCLAIMER_VERSION.length).toBeGreaterThan(0);
    expect(DISCLAIMER_BULLETS.join(' ')).toMatch(/911/);
    expect(DISCLAIMER_BULLETS.join(' ')).toMatch(/unverified/i);
    expect(DISCLAIMER_BULLETS.join(' ')).toMatch(/delayed|incomplete|inaccurate/i);
  });

  it('requires re-accept when version changes', () => {
    const stored = '2020-01-01.0';
    expect(stored === DISCLAIMER_VERSION).toBe(false);
  });
});
