import { z } from 'zod';

export const displayNameSchema = z
  .string()
  .transform((s) => s.trim())
  .refine((s) => s.length >= 1 && s.length <= 40, 'Display name must be 1–40 characters');

export const teamNameSchema = z
  .string()
  .transform((s) => s.trim())
  .refine((s) => s.length >= 1 && s.length <= 60, 'Team name must be 1–60 characters');

export const inviteCodeSchema = z
  .string()
  .transform((s) => s.trim().toUpperCase())
  .refine((s) => /^[A-Z0-9]{6,12}$/.test(s), 'Invite code looks invalid');

export const messageBodySchema = z
  .string()
  .transform((s) => s.trim())
  .refine((s) => s.length >= 1 && s.length <= 2000, 'Message must be 1–2000 characters');

export const incidentCardPayloadSchema = z.object({
  incidentId: z.string(),
  type: z.string(),
  category: z.string(),
  kind: z.enum(['official', 'realtime_intel', 'team']),
  sourceLabel: z.string(),
  verificationLabel: z.string(),
  occurredAt: z.string(),
  distanceMeters: z.number().optional(),
  latitude: z.number(),
  longitude: z.number(),
  freshnessNote: z.string().optional(),
  comment: z.string().max(500).optional(),
});

export const serviceCardPayloadSchema = z.object({
  serviceId: z.string(),
  name: z.string(),
  type: z.enum(['hospital', 'police', 'fire', 'urgent_care']),
  hasEmergencyDept: z.boolean().optional(),
  distanceMeters: z.number(),
  address: z.string().optional(),
  attribution: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  comment: z.string().max(500).optional(),
});

export type IncidentCardPayload = z.infer<typeof incidentCardPayloadSchema>;
export type ServiceCardPayload = z.infer<typeof serviceCardPayloadSchema>;

/** Strip anything that could be interpreted as HTML when rendering plain text. */
export function sanitizePlainText(input: string): string {
  return input.replace(/[<>&]/g, (ch) => {
    switch (ch) {
      case '<':
        return '‹';
      case '>':
        return '›';
      case '&':
        return '＆';
      default:
        return ch;
    }
  });
}
