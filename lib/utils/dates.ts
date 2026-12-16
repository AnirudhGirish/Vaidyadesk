/**
 * Calendar helpers that respect the clinic's timezone.
 *
 * Servers usually run in UTC, so `new Date().toISOString()` gives the wrong
 * calendar date for an Indian clinic between 00:00 and 05:30 IST. Every
 * "today" in the app goes through these helpers instead.
 */

export const DEFAULT_TIMEZONE = "Asia/Kolkata";

/** YYYY-MM-DD for `date` as seen in `timeZone`. */
export function isoDateInTz(date: Date, timeZone: string = DEFAULT_TIMEZONE): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function todayInTz(timeZone: string = DEFAULT_TIMEZONE): string {
  return isoDateInTz(new Date(), timeZone);
}

/** Adds whole days to a YYYY-MM-DD string (timezone-independent). */
export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/** Inclusive list of YYYY-MM-DD dates from `from` to `to`. */
export function dateRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to && out.length < 1000; d = addDays(d, 1)) out.push(d);
  return out;
}

export function firstOfMonth(isoDate: string): string {
  return isoDate.slice(0, 8) + "01";
}

/** Financial year label, e.g. "26-27" for an April start, "2026" for January. */
export function financialYear(isoDate: string, startMonth = 4): string {
  const [y, m] = isoDate.split("-").map(Number);
  const start = m >= startMonth ? y : y - 1;
  if (startMonth === 1) return String(start);
  return `${String(start).slice(-2)}-${String(start + 1).slice(-2)}`;
}

export function isIsoDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
}

/**
 * The UTC instant at which `isoDate` begins in `timeZone`
 * (for filtering timestamptz columns such as created_at by clinic day).
 */
export function startOfDayUtc(isoDate: string, timeZone: string = DEFAULT_TIMEZONE): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, hourCycle: "h23",
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(new Date(guess));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const asLocal = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  const offset = asLocal - guess; // tz offset in ms at that moment
  return new Date(guess - offset).toISOString();
}

/** Browser-side "today" in the device's own timezone (the clinic's, in practice). */
export function localToday(): string {
  return isoDateInTz(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone);
}
