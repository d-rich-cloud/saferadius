import type { ThreatSeverity, ThreatSourceKind } from '@/types/threat';

/**
 * Single source of truth for M3B / M4 map + list styling.
 * Shape + label differ by kind so color-blind users are not relying on hue alone.
 */

export type MarkerShape = 'circle' | 'diamond' | 'pin';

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
