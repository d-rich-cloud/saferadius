import { BLOCK_METERS, getRadiusMeters, RADIUS_OPTIONS } from '@/utils/radius';

describe('radius conversion', () => {
  it('uses 1 block = 80 m', () => {
    expect(BLOCK_METERS).toBe(80);
    expect(getRadiusMeters('1_block')).toBe(80);
    expect(RADIUS_OPTIONS[0]?.meters).toBe(80);
  });
});
