// Expo inlines EXPO_PUBLIC_* values at build time, so each must be read by its full name.
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const supabasePublishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';

// Where anyone can check a sick note or prescription (docs/SIGNING.md). Without it no QR code is printed.
const verifyUrl = process.env.EXPO_PUBLIC_VERIFY_URL ?? '';

export const env = {
  supabaseUrl,
  supabasePublishableKey,
  verifyUrl: verifyUrl.startsWith('https://') ? verifyUrl.replace(/\/$/, '') : '',
  isConfigured: supabaseUrl.startsWith('https://') && supabasePublishableKey.length > 0,
} as const;
