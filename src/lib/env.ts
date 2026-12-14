// Expo inlines EXPO_PUBLIC_* values at build time, so each must be read by its full name.
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const supabasePublishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';

export const env = {
  supabaseUrl,
  supabasePublishableKey,
  isConfigured: supabaseUrl.startsWith('https://') && supabasePublishableKey.length > 0,
} as const;
