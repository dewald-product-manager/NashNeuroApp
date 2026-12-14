import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';

import { supabase } from '@/lib/supabase';
import { env } from '@/lib/env';

export type Role = 'patient' | 'staff' | 'admin';

export type Profile = {
  id: string;
  role: Role;
  full_name: string | null;
};

type AuthState = {
  loading: boolean;
  session: Session | null;
  profile: Profile | null;
  isStaff: boolean;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

const signOut = async () => {
  await supabase.auth.signOut();
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sessionReady, setSessionReady] = useState(!env.isConfigured);
  const [session, setSession] = useState<Session | null>(null);
  // Which account the loaded profile belongs to, so a stale profile is never shown for a new sign-in.
  const [loaded, setLoaded] = useState<{ userId: string; profile: Profile | null } | null>(null);

  useEffect(() => {
    if (!env.isConfigured) return;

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

  // The profile (and so the role) comes from the database, never from anything the app stores.
  const userId = session?.user.id;
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    supabase
      .from('profiles')
      .select('id, role, full_name')
      .eq('id', userId)
      .single()
      .then(({ data }) => {
        if (!cancelled) setLoaded({ userId, profile: (data as Profile | null) ?? null });
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const profile = userId && loaded?.userId === userId ? loaded.profile : null;
  const loading = !sessionReady || (Boolean(userId) && loaded?.userId !== userId);

  const value = useMemo<AuthState>(
    () => ({
      loading,
      session,
      profile,
      // Only decides which screens to show. The database enforces what staff can see.
      isStaff: profile?.role === 'staff' || profile?.role === 'admin',
      signOut,
    }),
    [loading, session, profile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
