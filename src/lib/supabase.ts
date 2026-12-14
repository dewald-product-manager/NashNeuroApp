import { AppState, Platform } from 'react-native';
import { createClient } from '@supabase/supabase-js';

import { env } from './env';
import { secureStorage } from './secureStorage';

/**
 * The only way the app talks to the backend.
 *
 * It uses the publishable key, which is public by design. What a signed-in
 * person may read or change is decided on the server by row-level security,
 * never by this app: anything the app hides from a patient must also be
 * refused by the database.
 */
export const supabase = createClient(
  env.supabaseUrl || 'https://not-configured.invalid',
  env.supabasePublishableKey || 'not-configured',
  {
    auth: {
      storage: secureStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      flowType: 'pkce',
    },
  },
);

// Refresh tokens only while the app is in the foreground (Supabase's advice for React Native).
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
