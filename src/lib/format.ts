// Dates and money as South Africans write them, always in the practice's time zone.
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

/** Today's date in the practice's time zone, as 2027-03-03. */
export const todayIso = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ });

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

/** 1985-03-27 from DD / MM / YYYY, or null when it is not a date. */
export const typedToIso = (typed: string) => {
  const p = typed.match(/\d+/g) ?? [];
  if (p.length !== 3 || p[2]!.length !== 4) return null;
  const [d, m, y] = p.map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
  return t.toISOString().slice(0, 10);
};
