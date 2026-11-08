import type { QueryClient } from '@tanstack/react-query';

import { ackDeviceClear, pollDeviceClear, registerThisDevice } from '@/features/devices/api';
import { zeroizeAppData } from '@/features/privacy/zeroizeAppData';

export type DeviceClearCheck = 'cleared' | 'none' | 'offline';

/**
 * Asks the server, with this install's secret, whether a clear is waiting.
 * A push payload is never trusted. Offline failures do not clear the phone.
 */
export async function respondToPendingDeviceClear(
  queryClient: QueryClient,
): Promise<DeviceClearCheck> {
  try {
    const pending = await pollDeviceClear();
    if (!pending) {
      try {
        await registerThisDevice();
      } catch {
        // Registration needs a live session. The pending check already succeeded.
      }
      return 'none';
    }
    await zeroizeAppData(queryClient, { scope: 'remote' });
    try {
      await ackDeviceClear();
    } catch {
      // Local data is already cleared. The next launch polls again and acks.
    }
    return 'cleared';
  } catch {
    return 'offline';
  }
}
