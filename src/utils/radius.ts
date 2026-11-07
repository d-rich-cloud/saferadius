/**
 * Radius options for the map search area.
 *
 * Block size varies by city (and may become a user setting later).
 * For v1 we assume a typical US city block ≈ 80 meters (~1/20 mile).
 */

export const BLOCK_METERS = 80;
export const MILE_METERS = 1609;

export const RADIUS_OPTIONS = [
  { id: '1_block', label: '1 block', meters: BLOCK_METERS },
  { id: '3_blocks', label: '3 blocks', meters: BLOCK_METERS * 3 },
  { id: '5_blocks', label: '5 blocks', meters: BLOCK_METERS * 5 },
  { id: '1_mile', label: '1 mile', meters: MILE_METERS },
] as const;

export type RadiusOptionId = (typeof RADIUS_OPTIONS)[number]['id'];

export const DEFAULT_RADIUS_ID: RadiusOptionId = '3_blocks';

export function getRadiusMeters(id: RadiusOptionId): number {
  const option = RADIUS_OPTIONS.find((item) => item.id === id);
  if (!option) {
    return getRadiusMeters(DEFAULT_RADIUS_ID);
  }
  return option.meters;
}

export function isRadiusOptionId(value: string): value is RadiusOptionId {
  return RADIUS_OPTIONS.some((option) => option.id === value);
}
