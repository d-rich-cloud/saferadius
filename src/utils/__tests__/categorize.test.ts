import { categorizeOffense } from '@/utils/categorize';

describe('categorizeOffense', () => {
  it('maps violent offenses', () => {
    expect(categorizeOffense('HOMICIDE')).toEqual({ category: 'violent', severity: 5 });
    expect(categorizeOffense('ROBBERY')).toEqual({ category: 'violent', severity: 4 });
    expect(categorizeOffense('Aggravated Assault')).toEqual({
      category: 'violent',
      severity: 4,
    });
    expect(categorizeOffense('Shooting')).toEqual({ category: 'violent', severity: 5 });
  });

  it('maps property offenses', () => {
    expect(categorizeOffense('BURGLARY')).toEqual({ category: 'property', severity: 3 });
    expect(categorizeOffense('MOTOR VEHICLE THEFT')).toEqual({
      category: 'property',
      severity: 3,
    });
    expect(categorizeOffense('PETIT LARCENY')).toEqual({ category: 'property', severity: 2 });
  });

  it('maps disorder offenses', () => {
    expect(categorizeOffense('DISTURBANCE')).toEqual({ category: 'disorder', severity: 2 });
    expect(categorizeOffense('noise complaint')).toEqual({ category: 'disorder', severity: 1 });
    expect(categorizeOffense('HARRASSMENT 2')).toEqual({ category: 'disorder', severity: 2 });
  });

  it('defaults unknown labels to other/1', () => {
    expect(categorizeOffense('UNEXPLAINED ANOMALY')).toEqual({
      category: 'other',
      severity: 1,
    });
    expect(categorizeOffense('')).toEqual({ category: 'other', severity: 1 });
    expect(categorizeOffense(null)).toEqual({ category: 'other', severity: 1 });
  });
});
