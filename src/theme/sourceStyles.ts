import type { EmergencyServiceType } from '@/types/services';
import type { ThreatSeverity, ThreatSourceKind } from '@/types/threat';

/**
 * Single source of truth for M3B / M4 / M5 map + list styling.
 * Shape and label differ by kind so color-blind users are not relying on hue alone.
 */

export type MarkerShape = 'circle' | 'diamond' | 'pin' | 'cross' | 'shield' | 'flame' | 'avatar';

/** Distinct from threat kinds — never clustered with official/intel. */
export type TeamMemberStyle = {
  label: string;
  shape: 'avatar';
  color: string;
  legendTextLight: string;
  legendTextDark: string;
};

export const TEAM_MEMBER_STYLE: TeamMemberStyle = {
  label: 'Teammate location',
  shape: 'avatar',
  color: '#00897B',
  legendTextLight: '#00695C',
  legendTextDark: '#80CBC4',
};

export type SourceStyle = {
  kind: ThreatSourceKind;
  label: string;
  shortLabel: string;
  shape: MarkerShape;
  /** Base hue family for the kind */
  base: string;
  /** Light-mode legend text */
  legendTextLight: string;
  legendTextDark: string;
  severityColors: Record<ThreatSeverity, string>;
};

export type ServiceStyle = {
  type: EmergencyServiceType;
  label: string;
  shape: MarkerShape;
  color: string;
  legendTextLight: string;
  legendTextDark: string;
};

export const SOURCE_STYLES: Record<ThreatSourceKind, SourceStyle> = {
  official: {
    kind: 'official',
    label: 'Official report',
    shortLabel: 'Official',
    shape: 'circle',
    base: '#E65100',
    legendTextLight: '#5D4037',
    legendTextDark: '#FFCC80',
    severityColors: {
      1: '#FFF59D',
      2: '#FFD54F',
      3: '#FFB300',
      4: '#FB8C00',
      5: '#E53935',
    },
  },
  realtime_intel: {
    kind: 'realtime_intel',
    label: 'Real-time alert',
    shortLabel: 'Real-time',
    shape: 'diamond',
    base: '#6A1B9A',
    legendTextLight: '#4A148C',
    legendTextDark: '#E1BEE7',
    severityColors: {
      1: '#E1BEE7',
      2: '#CE93D8',
      3: '#AB47BC',
      4: '#8E24AA',
      5: '#6A1B9A',
    },
  },
  team: {
    kind: 'team',
    label: 'Team report — unverified',
    shortLabel: 'Team',
    shape: 'pin',
    base: '#1E88E5',
    legendTextLight: '#0D47A1',
    legendTextDark: '#90CAF9',
    severityColors: {
      1: '#BBDEFB',
      2: '#64B5F6',
      3: '#1E88E5',
      4: '#1565C0',
      5: '#0D47A1',
    },
  },
};

export function colorForIncident(kind: ThreatSourceKind, severity: ThreatSeverity): string {
  return SOURCE_STYLES[kind].severityColors[severity];
}

export function labelForKind(kind: ThreatSourceKind): string {
  return SOURCE_STYLES[kind].label;
}

export const SOURCE_LEGEND_ITEMS = (Object.keys(SOURCE_STYLES) as ThreatSourceKind[]).map(
  (kind) => ({
    kind,
    label: SOURCE_STYLES[kind].label,
    shape: SOURCE_STYLES[kind].shape,
    color: SOURCE_STYLES[kind].severityColors[3],
  }),
);

/** Neutral/green tones so services never look like threat markers. */
export const SERVICE_STYLES: Record<EmergencyServiceType, ServiceStyle> = {
  hospital: {
    type: 'hospital',
    label: 'Hospital',
    shape: 'cross',
    color: '#2E7D32',
    legendTextLight: '#1B5E20',
    legendTextDark: '#A5D6A7',
  },
  police: {
    type: 'police',
    label: 'Police',
    shape: 'shield',
    color: '#455A64',
    legendTextLight: '#37474F',
    legendTextDark: '#B0BEC5',
  },
  fire: {
    type: 'fire',
    label: 'Fire station',
    shape: 'flame',
    color: '#00695C',
    legendTextLight: '#004D40',
    legendTextDark: '#80CBC4',
  },
  urgent_care: {
    type: 'urgent_care',
    label: 'Urgent care (not ER)',
    shape: 'cross',
    color: '#558B2F',
    legendTextLight: '#33691E',
    legendTextDark: '#C5E1A5',
  },
};

export const SERVICE_LEGEND_ITEMS = (Object.keys(SERVICE_STYLES) as EmergencyServiceType[]).map(
  (type) => ({
    type,
    label: SERVICE_STYLES[type].label,
    shape: SERVICE_STYLES[type].shape,
    color: SERVICE_STYLES[type].color,
  }),
);
