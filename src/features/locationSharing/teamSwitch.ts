/**
 * Team id whose live location row the client must clear when the active team changes.
 * Returns null when sharing is off or the active team did not change.
 */
export function teamToClearOnSwitch(
  sharing: boolean,
  sharingTeamId: string | null,
  activeTeamId: string | null,
): string | null {
  if (!sharing) return null;
  if (sharingTeamId && activeTeamId && sharingTeamId !== activeTeamId) return sharingTeamId;
  return null;
}
