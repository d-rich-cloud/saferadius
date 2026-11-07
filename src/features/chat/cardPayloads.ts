import {
  incidentCardPayloadSchema,
  sanitizePlainText,
  serviceCardPayloadSchema,
  type IncidentCardPayload,
  type ServiceCardPayload,
} from '@/features/teams/validators';
import { labelForKind } from '@/theme/sourceStyles';
import type { EmergencyService } from '@/types/services';
import type { ThreatIncident } from '@/types/threat';

export function buildIncidentCardPayload(
  incident: ThreatIncident,
  options: { freshnessNote?: string; comment?: string } = {},
): IncidentCardPayload {
  const verificationLabel =
    incident.kind === 'team'
      ? 'Team report — unverified'
      : incident.kind === 'realtime_intel'
        ? 'Real-time intel'
        : 'Official report';

  return incidentCardPayloadSchema.parse({
    incidentId: incident.id,
    type: incident.type,
    category: incident.category,
    kind: incident.kind,
    sourceLabel: labelForKind(incident.kind),
    verificationLabel,
    occurredAt: incident.occurredAt,
    distanceMeters: incident.distanceMeters,
    latitude: incident.latitude,
    longitude: incident.longitude,
    freshnessNote: options.freshnessNote,
    comment: options.comment ? sanitizePlainText(options.comment.trim()) : undefined,
  });
}

export function buildServiceCardPayload(
  service: EmergencyService,
  attribution: string,
  comment?: string,
): ServiceCardPayload {
  return serviceCardPayloadSchema.parse({
    serviceId: service.id,
    name: service.name,
    type: service.type,
    hasEmergencyDept: service.hasEmergencyDept === true ? true : undefined,
    distanceMeters: service.distanceMeters,
    address: service.address,
    attribution,
    latitude: service.latitude,
    longitude: service.longitude,
    comment: comment ? sanitizePlainText(comment.trim()) : undefined,
  });
}

export function incidentCardBody(payload: IncidentCardPayload): string {
  const base = `${payload.type} · ${payload.verificationLabel}`;
  return payload.comment ? `${base}\n${payload.comment}` : base;
}

export function serviceCardBody(payload: ServiceCardPayload): string {
  const er =
    payload.type === 'hospital'
      ? payload.hasEmergencyDept
        ? ' · ER confirmed'
        : ' · ER not confirmed'
      : '';
  const base = `${payload.name}${er}`;
  return payload.comment ? `${base}\n${payload.comment}` : base;
}
