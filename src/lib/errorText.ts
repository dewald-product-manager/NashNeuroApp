import { accountErrorText } from './accountRules';

/**
 * Words a person can act on. The database's own messages (written for patients)
 * pass through; access refusals and network failures get a plain sentence instead.
 */
export function errorText(error: unknown): string {
  const account = accountErrorText((error as { code?: string } | null)?.code);
  if (account) return account;
  // Supabase returns plain objects with a message, not always an Error.
  const message = String((error as { message?: string } | null)?.message ?? error ?? '');
  if (/row-level security|permission denied|JWT|not allowed/i.test(message)) {
    return 'You are not allowed to do that. If you think you should be, contact the practice.';
  }
  if (/network|fetch|timed? ?out|failed to connect/i.test(message)) {
    return 'Could not reach the practice. Check your internet connection and try again.';
  }
  if (/violates|constraint|syntax|invalid input|null value/i.test(message)) {
    return 'Something in this form is not right. Check the answers and try again.';
  }
  return message || 'Something went wrong. Please try again.';
}
