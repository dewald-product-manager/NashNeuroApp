import { useCallback, useEffect, useRef, useState } from 'react';
import { useIsFocused } from 'expo-router';

import { accountErrorText } from './accountRules';

type Result = { data: unknown; error: { message: string; code?: string } | null };

/**
 * Unwraps a Supabase response: the data, or an Error carrying the server's message.
 * The caller states the row type it selected (the client is not generated from the schema).
 */
export async function must(query: PromiseLike<Result>): Promise<unknown> {
  const { data, error } = await query;
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return data;
}

/**
 * Words a person can act on. The database's own messages (written for patients)
 * pass through; access refusals and network failures get a plain sentence instead.
 */
export function errorText(error: unknown): string {
  const account = accountErrorText((error as { code?: string } | null)?.code);
  if (account) return account;
  const message = error instanceof Error ? error.message : String(error ?? '');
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

/**
 * Loads data when the screen comes into view (and again whenever key changes),
 * so a list is fresh after coming back from a detail screen.
 */
export function useLoad<T>(load: () => PromiseLike<T>, key = '') {
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });
  const [result, setResult] = useState<{ key: string; data?: T; error?: string } | null>(null);

  const run = useCallback(() => {
    let live = true;
    Promise.resolve(loadRef.current()).then(
      (data) => {
        if (live) setResult({ key, data });
      },
      (error: unknown) => {
        if (live) setResult({ key, error: errorText(error) });
      },
    );
    return () => {
      live = false;
    };
  }, [key]);

  // Not useFocusEffect: it never runs on the first screen after signing in or out, because the router
  // (SDK 58.1) sends no focus event when a guard swaps the screen. The list would load forever.
  const focused = useIsFocused();
  useEffect(() => (focused ? run() : undefined), [focused, run]);

  const current = result?.key === key ? result : null;
  return {
    data: current?.data,
    error: current?.error ?? null,
    loading: !current,
    reload: run,
  };
}
