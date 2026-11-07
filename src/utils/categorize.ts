import type { ThreatCategory, ThreatSeverity } from '@/types/threat';

export type OffenseClassification = {
  category: ThreatCategory;
  severity: ThreatSeverity;
};

/**
 * Lookup table: free-text offense labels → category + default severity.
 *
 * Matching is case-insensitive substring against the normalized label.
 * First match wins; keep more-specific phrases before broad ones.
 *
 * Guidance (v1):
 * - homicide / shooting / assault / robbery → violent, severity 4–5
 * - burglary / theft / vehicle theft → property, 2–3
 * - disturbance / noise → disorder, 1–2
 * - unknown → other, 1
 */
const OFFENSE_RULES: readonly {
  match: string;
  category: ThreatCategory;
  severity: ThreatSeverity;
  note: string;
}[] = [
  // Violent — severity 5
  { match: 'homicide', category: 'violent', severity: 5, note: 'Homicide' },
  { match: 'murder', category: 'violent', severity: 5, note: 'Murder' },
  { match: 'manslaughter', category: 'violent', severity: 5, note: 'Manslaughter' },
  { match: 'shooting', category: 'violent', severity: 5, note: 'Shooting' },
  { match: 'criminal sexual assault', category: 'violent', severity: 5, note: 'Sexual assault' },
  { match: 'sexual assault', category: 'violent', severity: 5, note: 'Sexual assault' },
  { match: 'rape', category: 'violent', severity: 5, note: 'Rape' },

  // Violent — severity 4
  { match: 'robbery', category: 'violent', severity: 4, note: 'Robbery' },
  { match: 'aggravated assault', category: 'violent', severity: 4, note: 'Aggravated assault' },
  { match: 'assault', category: 'violent', severity: 4, note: 'Assault' },
  { match: 'battery', category: 'violent', severity: 4, note: 'Battery' },
  { match: 'kidnap', category: 'violent', severity: 4, note: 'Kidnapping' },
  { match: 'weapons violation', category: 'violent', severity: 4, note: 'Weapons' },
  { match: 'weapon', category: 'violent', severity: 4, note: 'Weapons' },

  // Property — severity 3
  { match: 'motor vehicle theft', category: 'property', severity: 3, note: 'Vehicle theft' },
  { match: 'vehicle theft', category: 'property', severity: 3, note: 'Vehicle theft' },
  { match: 'auto theft', category: 'property', severity: 3, note: 'Vehicle theft' },
  { match: 'stolen vehicle', category: 'property', severity: 3, note: 'Vehicle theft' },
  { match: 'burglary', category: 'property', severity: 3, note: 'Burglary' },
  { match: 'arson', category: 'property', severity: 3, note: 'Arson' },
  { match: 'grand theft', category: 'property', severity: 3, note: 'Grand theft' },

  // Property — severity 2
  { match: 'theft', category: 'property', severity: 2, note: 'Theft' },
  { match: 'larceny', category: 'property', severity: 2, note: 'Larceny' },
  { match: 'shoplifting', category: 'property', severity: 2, note: 'Shoplifting' },
  { match: 'stolen property', category: 'property', severity: 2, note: 'Stolen property' },
  { match: 'vandalism', category: 'property', severity: 2, note: 'Vandalism' },
  { match: 'criminal damage', category: 'property', severity: 2, note: 'Criminal damage' },
  { match: 'forgery', category: 'property', severity: 2, note: 'Forgery' },
  { match: 'fraud', category: 'property', severity: 2, note: 'Fraud' },

  // Disorder — severity 2
  { match: 'disturbance', category: 'disorder', severity: 2, note: 'Disturbance' },
  { match: 'disorderly', category: 'disorder', severity: 2, note: 'Disorderly conduct' },
  { match: 'harassment', category: 'disorder', severity: 2, note: 'Harassment' },
  { match: 'harrassment', category: 'disorder', severity: 2, note: 'Harassment (NYC spelling)' },

  // Disorder — severity 1
  { match: 'noise', category: 'disorder', severity: 1, note: 'Noise' },
  { match: 'trespass', category: 'disorder', severity: 1, note: 'Trespass' },
  { match: 'liquor', category: 'disorder', severity: 1, note: 'Liquor law' },
  { match: 'public peace', category: 'disorder', severity: 1, note: 'Public peace' },
];

const DEFAULT_CLASSIFICATION: OffenseClassification = {
  category: 'other',
  severity: 1,
};

export function categorizeOffense(label: string | null | undefined): OffenseClassification {
  if (!label || !label.trim()) {
    return { ...DEFAULT_CLASSIFICATION };
  }

  const normalized = label.toLowerCase().trim();

  for (const rule of OFFENSE_RULES) {
    if (normalized.includes(rule.match)) {
      return { category: rule.category, severity: rule.severity };
    }
  }

  return { ...DEFAULT_CLASSIFICATION };
}
