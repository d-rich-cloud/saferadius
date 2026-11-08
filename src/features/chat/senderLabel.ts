/** Label shown above a chat bubble when the sender account is gone. */
export function deletedSenderLabel(message: {
  sender_id: string | null;
  payload?: Record<string, unknown> | null;
}): 'Deleted user' | null {
  const payload = message.payload ?? {};
  if (payload.redactedSender === true || message.sender_id == null) return 'Deleted user';
  return null;
}
