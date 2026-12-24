import * as Linking from 'expo-linking';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { captureInviteFromUrl } from '@/features/teams/inviteLink';

/** Captures saferadius://join?code=… (and cold-start URLs) into pending invite storage. */
export function InviteDeepLinkListener() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const capture = async (url: string) => {
      const code = await captureInviteFromUrl(url);
      if (code) {
        void queryClient.invalidateQueries({ queryKey: ['pending-invite'] });
      }
    };

    void Linking.getInitialURL().then((url) => {
      if (url) void capture(url);
    });
    const sub = Linking.addEventListener('url', ({ url }) => {
      void capture(url);
    });
    return () => sub.remove();
  }, [queryClient]);

  return null;
}
