import { nextRealtimeTopic } from '@/lib/realtimeTopic';

describe('nextRealtimeTopic', () => {
  it('does not reuse a topic', () => {
    const first = nextRealtimeTopic('membership:user-1');
    const second = nextRealtimeTopic('membership:user-1');
    expect(first).not.toBe(second);
    expect(first.startsWith('membership:user-1:')).toBe(true);
    expect(second.startsWith('membership:user-1:')).toBe(true);
  });
});
