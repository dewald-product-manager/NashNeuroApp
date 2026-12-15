import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { backend, type FormsDevice, type Session } from '@/lib/backend';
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
export type Area = 'index' | 'forms-mode' | '(auth)' | 'mfa' | 'new-password' | '(patient)' | '(staff)';

type AuthState = {
  area: Area;
  session: Session | null;
  /** This device is locked to forms for patients. Nobody is signed in then. */
  formsDevice: FormsDevice | null;
  profile: Profile | null;
  /** Reception, the doctor or an admin: decides which screens to show, nothing more. */
  isStaff: boolean;
  isDoctor: boolean;
  isAdmin: boolean;
  /** The account could not be read (no connection): offer to try again, show nothing else. */
  unreachable: boolean;
  retry: () => void;
  /** This sign-in was restored from storage when the app started, not typed in just now. */
  restored: boolean;
  /** Reads the account again, after MFA. */
  refreshMfa: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

const signOut = () => backend.auth.signOut();

type Loaded = { userId: string; profile: Profile | null; mfaRequired: boolean };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sessionReady, setSessionReady] = useState(!env.isConfigured);
  const [session, setSession] = useState<Session | null>(null);
  const [formsDevice, setFormsDevice] = useState<FormsDevice | null>(null);
  // Which account the loaded details belong to, so stale details are never shown for a new sign-in.
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [restoredUser, setRestoredUser] = useState<string | null>(null);

  useEffect(() => {
    if (!env.isConfigured) return;
    clearViewedFiles();

    void Promise.all([backend.auth.getSession(), backend.formsMode.device()]).then(([kept, device]) => {
      setFormsDevice(device);
      setRestoredUser(kept?.user.id ?? null);
      setSession(kept);
      setSessionReady(true);
      // Time may have run out while the app was closed, or the practice may have ended the session.
      if (kept) void backend.auth.refresh();
    });
    return backend.auth.onChange((next, device) => {
      if (!next) {
        // Signed out, by the person or by the server: nothing about them stays on the device.
        setRestoredUser(null);
        clearViewedFiles();
        void clearReminderNotifications();
      }
      setSession(next);
      setFormsDevice(device);
    });
  }, []);

  const userId = session?.user.id;
  // The token changes after MFA, which is part of what decides staff access.
  const accessToken = session?.access_token;

  const loadDetails = useCallback(async (id: string): Promise<Loaded> => {
    // The profile (and so the role) comes from the database, never from anything the app stores.
    const [{ data: profile, error }, { data: settings }] = await Promise.all([
      backend.from('profiles').select('id, role, full_name').eq('id', id).single(),
      backend.from('app_settings').select('require_staff_mfa').maybeSingle(),
    ]);
    // Never mistake "could not ask" for "is not staff": that would throw a doctor out of a half-written prescription.
    if (error) throw error;
    return {
      userId: id,
      profile: (profile as Profile | null) ?? null,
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
      // Details already loaded for this account stay in use; the next sign-in or start reads them again.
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
    try {
      setLoaded(await loadDetails(userId));
    } catch {
      setFailedFor(userId);
    }
  }, [userId, loadDetails]);

  const current = userId && loaded?.userId === userId ? loaded : null;
  const profile = current?.profile ?? null;
  const loading = !sessionReady || (Boolean(userId) && !current);
  const role = profile?.role;
  const isStaff = role === 'staff' || role === 'doctor' || role === 'admin';

  // A staff session has passed MFA, or the practice has switched MFA off.
  const staffVerified = isStaff && (session?.aal === 'aal2' || current?.mfaRequired === false);

  let area: Area;
  // Before anything else: a device in patients' hands shows the forms and nothing more, also after a restart.
  if (formsDevice) area = 'forms-mode';
  else if (loading) area = 'index';
  else if (!session) area = '(auth)';
  // Staff pass their second step before anything else, including a new password.
  else if (isStaff && !staffVerified) area = 'mfa';
  else if (session.recovery) area = 'new-password';
  else area = isStaff ? '(staff)' : '(patient)';

  const value = useMemo<AuthState>(
    () => ({
      area,
      session,
      formsDevice,
      profile,
      isStaff,
      isDoctor: role === 'doctor',
      isAdmin: role === 'admin',
      unreachable: area === 'index' && Boolean(userId) && failedFor === userId,
      retry,
      restored: Boolean(userId) && restoredUser === userId,
      refreshMfa,
      signOut,
    }),
    [area, session, formsDevice, profile, isStaff, role, refreshMfa, retry, userId, failedFor, restoredUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
