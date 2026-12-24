const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** Human-readable relative time for incident labels. */
export function formatTimeAgo(isoDate: string, now: Date = new Date()): string {
  const then = Date.parse(isoDate);
  if (Number.isNaN(then)) {
    return 'unknown time';
  }

  const delta = Math.max(0, now.getTime() - then);

  if (delta < MINUTE_MS) {
    return 'just now';
  }
  if (delta < HOUR_MS) {
    const minutes = Math.floor(delta / MINUTE_MS);
    return `${minutes}m ago`;
  }
  if (delta < DAY_MS) {
    const hours = Math.floor(delta / HOUR_MS);
    return `${hours}h ago`;
  }

  const days = Math.floor(delta / DAY_MS);
  if (days < 14) {
    return `${days}d ago`;
  }

  return new Date(then).toLocaleDateString();
}

/** Calendar date for "as of" notes. Uses UTC so tests and devices agree. */
export function formatAsOfDate(isoDate: string): string | null {
  const then = Date.parse(isoDate);
  if (Number.isNaN(then)) {
    return null;
  }
  return new Date(then).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function hoursSince(isoDate: string, now: Date = new Date()): number | null {
  const then = Date.parse(isoDate);
  if (Number.isNaN(then)) {
    return null;
  }
  return (now.getTime() - then) / HOUR_MS;
}

export function toIso(date: Date): string {
  return date.toISOString();
}
