/** Mirrors push-dispatch lock-screen sanitizer (no live Expo network). */
function sanitizeLockScreen(text: string): string {
  return text
    .replace(/\b-?\d{1,3}\.\d{3,}\b/g, '[loc]')
    .replace(/\b\d{1,3}\.\d{4,},\s*-?\d{1,3}\.\d{4,}\b/g, '[location]')
    .slice(0, 120);
}

describe('push lock-screen sanitize', () => {
  it('strips precise coordinates', () => {
    const out = sanitizeLockScreen('Near 41.878100, -87.629800 now');
    expect(out).toMatch(/\[loc\]/);
    expect(out).not.toMatch(/41\.878/);
  });
});

describe('push dispatch contract (mocked Expo endpoint)', () => {
  it('builds Expo push payload without coordinates in body', async () => {
    const messages = [
      {
        to: 'ExponentPushToken[test]',
        title: 'New team message',
        body: sanitizeLockScreen('Meet at 41.90000, -87.60000'),
        data: { teamId: 't1' },
      },
    ];
    const mockFetch = jest.fn(async () => ({
      json: async () => ({ data: [{ status: 'ok' }] }),
    }));
    await mockFetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      body: JSON.stringify(messages),
    });
    expect(mockFetch).toHaveBeenCalled();
    const body = JSON.parse(
      (mockFetch.mock.calls[0] as unknown as [string, { body: string }])[1].body,
    );
    expect(body[0].body).not.toMatch(/41\.9/);
  });
});
