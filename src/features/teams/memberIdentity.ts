/** Stable hues so teammates are not all the same marker. Not red rings. */
const MEMBER_COLORS = [
  '#00695C',
  '#1565C0',
  '#6A1B9A',
  '#EF6C00',
  '#455A64',
  '#2E7D32',
  '#00838F',
  '#5D4037',
] as const;

export function memberColor(userId: string): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i += 1) {
    hash = (Math.imul(hash, 31) + userId.charCodeAt(i)) >>> 0;
  }
  return MEMBER_COLORS[hash % MEMBER_COLORS.length] ?? MEMBER_COLORS[0];
}

export function memberInitial(displayName?: string | null, userId?: string | null): string {
  const source = displayName?.trim() || userId?.trim() || '?';
  return source.charAt(0).toUpperCase();
}

export function memberDisplayName(displayName?: string | null, userId?: string | null): string {
  const named = displayName?.trim();
  if (named) return named;
  if (userId) return `Teammate ${userId.slice(0, 8)}`;
  return 'Teammate';
}

export function canEditTeamAsset(role: string | null | undefined): boolean {
  return role === 'owner' || role === 'admin';
}

export function teamMemberAccessibilityLabel(input: {
  displayName?: string | null;
  userId?: string | null;
  role?: string | null;
  updatedLabel?: string | null;
  stale?: boolean;
  isAsset?: boolean;
}): string {
  const name = memberDisplayName(input.displayName, input.userId);
  const role = input.role ? `, ${input.role}` : '';
  const when = input.updatedLabel ? `, updated ${input.updatedLabel}` : '';
  const stale = input.stale ? ', stale' : '';
  const asset = input.isAsset ? 'Team asset. ' : 'Teammate. ';
  return `${asset}${name}${role}${when}${stale}`;
}
