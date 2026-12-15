// Dates and money as South Africans write them, always in the practice's time zone.
import { parseDate } from '../forms/field-rules.js';

const TZ = 'Africa/Johannesburg';

const parts = (value: string | Date, options: Intl.DateTimeFormatOptions) =>
  new Date(value).toLocaleString('en-ZA', { timeZone: TZ, ...options });

/** 3 March 2027 */
export const formatDate = (value: string | Date) =>
  parts(value, { day: 'numeric', month: 'long', year: 'numeric' });

/** Wed 3 Mar */
export const formatDay = (value: string | Date) =>
  parts(value, { weekday: 'short', day: 'numeric', month: 'short' });

/** 14:30 */
export const formatTime = (value: string | Date) =>
  parts(value, { hour: '2-digit', minute: '2-digit', hour12: false });

/** 3 March 2027, 14:30 */
export const formatDateTime = (value: string | Date) => `${formatDate(value)}, ${formatTime(value)}`;

/** R 1 250.00 */
export const formatRand = (cents: number) =>
  `R ${(cents / 100).toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** A date-only value (2027-03-03) without shifting it across midnight. */
export const formatDateOnly = (isoDate: string) => {
  const [y, m, d] = isoDate.split('-').map(Number);
  return formatDate(new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1, 12)));
};

/**
 * A moment's date in the practice's time zone, as 2027-03-03. South Africa is UTC+2 all year.
 * Never read from toLocaleDateString: what a locale prints changes with the Android version.
 */
export const toIsoDate = (value: string | number | Date) =>
  new Date(new Date(value).getTime() + 2 * 3600_000).toISOString().slice(0, 10);

/** Today's date in the practice's time zone, as 2027-03-03. */
export const todayIso = () => toIsoDate(Date.now());

/** 14:30 in the practice's time zone, for a field that will be read back. */
export const toIsoTime = (value: string | number | Date) =>
  new Date(new Date(value).getTime() + 2 * 3600_000).toISOString().slice(11, 16);

/** A date some days from an ISO date, as an ISO date. */
export const addDays = (isoDate: string, days: number) => {
  const [y, m, d] = isoDate.split('-').map(Number);
  const t = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + days));
  return t.toISOString().slice(0, 10);
};

/** DD / MM / YYYY, the way the forms ask for dates, from 1985-03-27. */
export const isoToTyped = (isoDate: string | null | undefined) => {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.slice(0, 10).split('-');
  return `${d} / ${m} / ${y}`;
};

/** 1985-03-27 from a typed date, by the same rules the forms check with, or null when it is not a date. */
export const typedToIso = (typed: string): string | null => parseDate(typed)?.toISOString().slice(0, 10) ?? null;

/** Puts the slashes in while a date is typed: number keyboards have none. Deleting is left alone. */
export function typeDate(next: string, previous: string): string {
  const iso = next.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) return `${iso[3]!.padStart(2, '0')} / ${iso[2]!.padStart(2, '0')} / ${iso[1]}`;
  if (next.length < previous.length) return next.replace(/[\s/]+$/, '');
  // Someone typing their own separators (1/3/1985) knows what they mean.
  const groups = next.split(/[^\d]+/).filter(Boolean);
  const ours = /^\d{0,2}( \/ \d{0,2}( \/ \d{0,4})?)?\d*$/.test(next);
  if (!ours && groups.some((g, i) => i < 2 && g.length === 1)) return next;
  const digits = next.replace(/\D/g, '').slice(0, 8);
  const [d, m, y] = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)];
  if (digits.length < 2) return digits;
  if (digits.length < 4) return `${d} / ${m}`;
  return `${d} / ${m} / ${y}`;
}
