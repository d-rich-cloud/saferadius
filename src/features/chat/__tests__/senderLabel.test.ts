import { deletedSenderLabel } from '@/features/chat/senderLabel';

describe('deleted sender label', () => {
  it('shows Deleted user when the account wipe redacts the sender', () => {
    expect(
      deletedSenderLabel({
        sender_id: null,
        payload: { redactedSender: true },
      }),
    ).toBe('Deleted user');
  });

  it('shows Deleted user when the sender id was nulled by the auth delete', () => {
    expect(deletedSenderLabel({ sender_id: null, payload: {} })).toBe('Deleted user');
  });

  it('does not label a normal message', () => {
    expect(deletedSenderLabel({ sender_id: 'user-1', payload: {} })).toBeNull();
  });
});
