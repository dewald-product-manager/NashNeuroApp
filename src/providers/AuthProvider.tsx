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

type AuthState = {
  loading: boolean;
  session: Session | null;
  profile: Profile | null;
  /** Reception, the doctor or an admin: decides which screens to show, nothing more. */
  isStaff: boolean;
  isDoctor: boolean;
  isAdmin: boolean;
  /** True once a staff session has passed MFA, or when the practice has switched MFA off. */
  staffVerified: boolean;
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

  useEffect(() => {
    if (!env.isConfigured) return;
    clearViewedFiles();

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setSessionReady(true);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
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

  const current = userId && loaded?.userId === userId ? loaded : null;
  const profile = current?.profile ?? null;
  const loading = !sessionReady || (Boolean(userId) && !current);
  const role = profile?.role;
  const isStaff = role === 'staff' || role === 'doctor' || role === 'admin';

  const value = useMemo<AuthState>(
    () => ({
      loading,
      session,
      profile,
      isStaff,
      isDoctor: role === 'doctor',
      isAdmin: role === 'admin',
      staffVerified: isStaff && (current?.aal2 === true || current?.mfaRequired === false),
      refreshMfa,
      signOut,
    }),
    [loading, session, profile, isStaff, role, current?.aal2, current?.mfaRequired, refreshMfa],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
