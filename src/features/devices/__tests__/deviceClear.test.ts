import type { QueryClient } from '@tanstack/react-query';

import { respondToPendingDeviceClear } from '@/features/devices/deviceClear';
import { zeroizeAppData } from '@/features/privacy/zeroizeAppData';

const mockPoll = jest.fn();
const mockAck = jest.fn();
const mockRegister = jest.fn();

jest.mock('@/features/devices/api', () => ({
  pollDeviceClear: (...args: unknown[]) => mockPoll(...args),
  ackDeviceClear: (...args: unknown[]) => mockAck(...args),
  registerThisDevice: (...args: unknown[]) => mockRegister(...args),
}));

jest.mock('@/features/privacy/zeroizeAppData', () => ({
  zeroizeAppData: jest.fn(async () => ({
    localCleared: true,
    location: 'skipped',
    pushTokens: 'skipped',
    session: 'local-only',
  })),
}));

describe('respondToPendingDeviceClear', () => {
  const queryClient = { clear: jest.fn() } as unknown as QueryClient;

  beforeEach(() => {
    mockPoll.mockReset();
    mockAck.mockReset();
    mockRegister.mockReset();
    (zeroizeAppData as jest.Mock).mockClear();
  });

  it('does not clear when the server is unreachable', async () => {
    mockPoll.mockRejectedValue(new Error('offline'));
    await expect(respondToPendingDeviceClear(queryClient)).resolves.toBe('offline');
    expect(zeroizeAppData).not.toHaveBeenCalled();
    expect(mockAck).not.toHaveBeenCalled();
  });

  it('registers this phone when nothing is pending', async () => {
    mockPoll.mockResolvedValue(false);
    await expect(respondToPendingDeviceClear(queryClient)).resolves.toBe('none');
    expect(zeroizeAppData).not.toHaveBeenCalled();
    expect(mockRegister).toHaveBeenCalled();
  });

  it('clears local app data once a pending request is verified', async () => {
    mockPoll.mockResolvedValue(true);
    mockAck.mockResolvedValue(undefined);
    await expect(respondToPendingDeviceClear(queryClient)).resolves.toBe('cleared');
    expect(zeroizeAppData).toHaveBeenCalledWith(queryClient, { scope: 'remote' });
    expect(mockAck).toHaveBeenCalledTimes(1);
  });

  it('still reports cleared if the acknowledgement has to wait for the next launch', async () => {
    mockPoll.mockResolvedValue(true);
    mockAck.mockRejectedValue(new Error('offline'));
    await expect(respondToPendingDeviceClear(queryClient)).resolves.toBe('cleared');
    expect(zeroizeAppData).toHaveBeenCalledWith(queryClient, { scope: 'remote' });
  });
});
