import {
  displayNameSchema,
  inviteCodeSchema,
  messageBodySchema,
  sanitizePlainText,
} from '@/features/teams/validators';

describe('validators', () => {
  it('trims and enforces display name length', () => {
    expect(displayNameSchema.parse('  Ada  ')).toBe('Ada');
    expect(() => displayNameSchema.parse('')).toThrow();
    expect(() => displayNameSchema.parse('x'.repeat(41))).toThrow();
  });

  it('normalizes invite codes', () => {
    expect(inviteCodeSchema.parse('abc12345')).toBe('ABC12345');
  });

  it('validates message bodies', () => {
    expect(messageBodySchema.parse('  hi  ')).toBe('hi');
    expect(() => messageBodySchema.parse('')).toThrow();
  });

  it('strips HTML-ish characters from plain text', () => {
    expect(sanitizePlainText('<script>&')).toContain('‹');
    expect(sanitizePlainText('<script>&')).not.toContain('<');
  });
});
