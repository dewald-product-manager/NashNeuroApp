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
  /** Re-reads the session's assurance level, after MFA. */
  refreshMfa: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

const signOut = async () => {
  clearViewedFiles();
  await clearReminderNotifications();
  await supabase.auth.signOut();
};

type Loaded = { userId: string; profile: Profile | null; aal2: boolean; mfaRequired: boolean };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sessionReady, setSessionReady] = useState(!env.isConfigured);
  const [session, setSession] = useState<Session | null>(null);
  // Which account the loaded details belong to, so stale details are never shown for a new sign-in.
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  // True after a "forgot your password" code was accepted, until a new password is saved.
  const [choosingPassword, setChoosingPassword] = useState(false);

  useEffect(() => {
    if (!env.isConfigured) return;
    clearViewedFiles();

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setSessionReady(true);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'PASSWORD_RECOVERY') setChoosingPassword(true);
      if (event === 'SIGNED_OUT') setChoosingPassword(false);
      setSession(next);
      setSessionReady(true);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id;
  // The JWT changes after MFA; its assurance level is part of what decides staff access.
  const accessToken = session?.access_token;

  const loadDetails = useCallback(async (id: string): Promise<Loaded> => {
    // The profile (and so the role) comes from the database, never from anything the app stores.
    const [{ data: profile }, { data: aal }, { data: settings }] = await Promise.all([
      supabase.from('profiles').select('id, role, full_name').eq('id', id).single(),
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      supabase.from('app_settings').select('require_staff_mfa').maybeSingle(),
    ]);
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
    loadDetails(userId).then((next) => {
      if (!cancelled) setLoaded(next);
    });
    return () => {
      cancelled = true;
    };
  }, [userId, accessToken, loadDetails]);

  const refreshMfa = useCallback(async () => {
    if (!userId) return;
    await supabase.auth.refreshSession();
    setLoaded(await loadDetails(userId));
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
      refreshMfa,
      signOut,
    }),
    [area, session, profile, isStaff, role, passwordChosen, refreshMfa],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
