let topicSequence = 0;

/**
 * Supabase reuses a channel when the topic matches. Calling `.on()` on a
 * channel that is already subscribed throws. Each effect needs its own topic.
 */
export function nextRealtimeTopic(prefix: string): string {
  topicSequence += 1;
  return `${prefix}:${topicSequence}`;
}
