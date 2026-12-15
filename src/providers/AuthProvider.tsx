import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';

import { supabase } from '@/lib/supabase';
import { env } from '@/lib/env';
import { clearViewedFiles } from '@/lib/files';
import { clearReminderNotifications } from '@/lib/reminders';

export type Role = 'patient' | 'staff' | 'doctor' | 'admin';

export type Profile = {
  id: string;
  role: Role;
  full_name: string | null;
};

/**
 * The one part of the app this person can open now, named as in src/app/_layout.tsx.
 * 'index' while the account is still loading. This only shapes navigation: the database refuses
 * staff data to patients, and to staff without MFA, whatever the app shows.
 */
export type Area = 'index' | '(auth)' | 'mfa' | 'new-password' | '(patient)' | '(staff)';

type AuthState = {
  area: Area;
  session: Session | null;
  profile: Profile | null;
  /** Reception, the doctor or an admin: decides which screens to show, nothing more. */
  isStaff: boolean;
  isDoctor: boolean;
  isAdmin: boolean;
  /** Call once a new password is saved, after "forgot your password". */
  passwordChosen: () => void;
  /** The account could not be read (no connection): offer to try again, show nothing else. */
  unreachable: boolean;
  retry: () => void;
  /** This sign-in was restored from storage when the app started, not typed in just now. */
  restored: boolean;
  /** Re-reads the session's assurance level, after MFA. */
  refreshMfa: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

const signOut = async () => {
  clearViewedFiles();
  await clearReminderNotifications();
  // This device only, and it works without a connection: the session is removed here before the server is told.
  await supabase.auth.signOut({ scope: 'local' });
};

type Loaded = { userId: string; profile: Profile | null; aal2: boolean; mfaRequired: boolean };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sessionReady, setSessionReady] = useState(!env.isConfigured);
  const [session, setSession] = useState<Session | null>(null);
  // Which account the loaded details belong to, so stale details are never shown for a new sign-in.
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  // True after a "forgot your password" code was accepted, until a new password is saved.
  const [choosingPassword, setChoosingPassword] = useState(false);
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [restoredUser, setRestoredUser] = useState<string | null>(null);

  useEffect(() => {
    if (!env.isConfigured) return;
    clearViewedFiles();

    supabase.auth.getSession().then(({ data }) => {
      setRestoredUser(data.session?.user.id ?? null);
      setSession(data.session);
      setSessionReady(true);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'PASSWORD_RECOVERY') setChoosingPassword(true);
      if (event === 'SIGNED_OUT') {
        setChoosingPassword(false);
        setRestoredUser(null);
      }
      // getSession() above decides what was restored; this event only repeats it.
      if (event === 'INITIAL_SESSION') return;
      setSession(next);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id;
  // The JWT changes after MFA; its assurance level is part of what decides staff access.
  const accessToken = session?.access_token;

  const loadDetails = useCallback(async (id: string): Promise<Loaded> => {
    // The profile (and so the role) comes from the database, never from anything the app stores.
    const [{ data: profile, error }, { data: aal }, { data: settings }] = await Promise.all([
      supabase.from('profiles').select('id, role, full_name').eq('id', id).single(),
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      supabase.from('app_settings').select('require_staff_mfa').maybeSingle(),
    ]);
    // Never mistake "could not ask" for "is not staff": that would throw a doctor out of a half-written prescription.
    if (error) throw error;
    return {
      userId: id,
      profile: (profile as Profile | null) ?? null,
      aal2: aal?.currentLevel === 'aal2',
      mfaRequired: (settings as { require_staff_mfa?: boolean } | null)?.require_staff_mfa ?? true,
    };
  }, []);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    loadDetails(userId).then(
      (next) => {
        if (cancelled) return;
        setLoaded(next);
        setFailedFor(null);
      },
      // Details already loaded for this account stay in use; the next token refresh reads them again.
      () => {
        if (!cancelled) setFailedFor(userId);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [userId, accessToken, loadDetails, attempt]);

  const retry = useCallback(() => {
    setFailedFor(null);
    setAttempt((n) => n + 1);
  }, []);

  const refreshMfa = useCallback(async () => {
    if (!userId) return;
    await supabase.auth.refreshSession();
    try {
      setLoaded(await loadDetails(userId));
    } catch {
      setFailedFor(userId);
    }
  }, [userId, loadDetails]);

  const passwordChosen = useCallback(() => setChoosingPassword(false), []);

  const current = userId && loaded?.userId === userId ? loaded : null;
  const profile = current?.profile ?? null;
  const loading = !sessionReady || (Boolean(userId) && !current);
  const role = profile?.role;
  const isStaff = role === 'staff' || role === 'doctor' || role === 'admin';

  // A staff session has passed MFA, or the practice has switched MFA off.
  const staffVerified = isStaff && (current?.aal2 === true || current?.mfaRequired === false);

  let area: Area;
  if (loading) area = 'index';
  else if (!session) area = '(auth)';
  // Staff pass their second step before anything else, including a new password.
  else if (isStaff && !staffVerified) area = 'mfa';
  else if (choosingPassword) area = 'new-password';
  else area = isStaff ? '(staff)' : '(patient)';

  const value = useMemo<AuthState>(
    () => ({
      area,
      session,
      profile,
      isStaff,
      isDoctor: role === 'doctor',
      isAdmin: role === 'admin',
      passwordChosen,
      unreachable: area === 'index' && Boolean(userId) && failedFor === userId,
      retry,
      restored: Boolean(userId) && restoredUser === userId,
      refreshMfa,
      signOut,
    }),
    [area, session, profile, isStaff, role, passwordChosen, refreshMfa, retry, userId, failedFor, restoredUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
