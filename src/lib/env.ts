// Expo inlines EXPO_PUBLIC_* values at build time, so each must be read by its full name.
const given = (process.env.EXPO_PUBLIC_API_URL ?? '').trim().replace(/\/+$/, '');

// Always encrypted, except to a server on the developer's own computer (npm run server).
const isLocal = process.env.NODE_ENV !== 'production' && /^http:\/\/[^/]+$/.test(given);
const apiUrl = /^https:\/\/[^/]+$/.test(given) || isLocal ? given : '';

export const env = {
  /** The practice's server: the app's data under /api, and the page that checks documents under /check. */
  apiUrl,
  /** Where anyone can check a sick note or prescription (docs/SIGNING.md). Empty while developing: no QR code then. */
  verifyUrl: apiUrl.startsWith('https://') ? `${apiUrl}/check` : '',
  isConfigured: apiUrl.length > 0,
} as const;
