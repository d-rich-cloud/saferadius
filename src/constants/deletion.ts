/**
 * Chat message handling when a user deletes their account.
 * KEEP_REDACTED (default): leave messages in team history, replace sender display with "Deleted user".
 * Switch to DELETE_MESSAGES to hard-delete the user's messages instead.
 */
export const ACCOUNT_DELETION_CHAT_POLICY = 'KEEP_REDACTED' as const;

export type AccountDeletionChatPolicy = typeof ACCOUNT_DELETION_CHAT_POLICY;
