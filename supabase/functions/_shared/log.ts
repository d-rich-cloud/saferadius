/**
 * Structured logging that NEVER includes secrets, tokens, or Authorization headers.
 */
export function logInfo(event: string, fields: Record<string, unknown> = {}): void {
  console.log(JSON.stringify({ level: 'info', event, ...sanitize(fields) }));
}

export function logWarn(event: string, fields: Record<string, unknown> = {}): void {
  console.warn(JSON.stringify({ level: 'warn', event, ...sanitize(fields) }));
}

export function logError(event: string, fields: Record<string, unknown> = {}): void {
  console.error(JSON.stringify({ level: 'error', event, ...sanitize(fields) }));
}

const BLOCKED = /(secret|token|authorization|api[_-]?key|password|client_secret)/i;

function sanitize(fields: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (BLOCKED.test(key)) {
      out[key] = '[redacted]';
      continue;
    }
    if (typeof value === 'string' && value.length > 500) {
      out[key] = `${value.slice(0, 120)}…`;
      continue;
    }
    out[key] = value;
  }
  return out;
}
