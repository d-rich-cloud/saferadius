import type { ThreatCategory, ThreatSeverity } from './types.ts';

const RULES: readonly { match: string; category: ThreatCategory; severity: ThreatSeverity }[] = [
  { match: 'homicide', category: 'violent', severity: 5 },
  { match: 'murder', category: 'violent', severity: 5 },
  { match: 'shooting', category: 'violent', severity: 5 },
  { match: 'rape', category: 'violent', severity: 5 },
  { match: 'robbery', category: 'violent', severity: 4 },
  { match: 'assault', category: 'violent', severity: 4 },
  { match: 'battery', category: 'violent', severity: 4 },
  { match: 'weapon', category: 'violent', severity: 4 },
  { match: 'burglary', category: 'property', severity: 3 },
  { match: 'vehicle theft', category: 'property', severity: 3 },
  { match: 'motor vehicle', category: 'property', severity: 3 },
  { match: 'arson', category: 'property', severity: 3 },
  { match: 'theft', category: 'property', severity: 2 },
  { match: 'larceny', category: 'property', severity: 2 },
  { match: 'vandalism', category: 'property', severity: 2 },
  { match: 'disturbance', category: 'disorder', severity: 2 },
  { match: 'harassment', category: 'disorder', severity: 2 },
  { match: 'noise', category: 'disorder', severity: 1 },
];

export function categorizeOffense(label: string | null | undefined): {
  category: ThreatCategory;
  severity: ThreatSeverity;
} {
  if (!label?.trim()) return { category: 'other', severity: 1 };
  const n = label.toLowerCase();
  for (const rule of RULES) {
    if (n.includes(rule.match)) return { category: rule.category, severity: rule.severity };
  }
  return { category: 'other', severity: 1 };
}
