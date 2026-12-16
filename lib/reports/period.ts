import { addDays, isIsoDate } from "@/lib/utils/dates";

/** Reads from_date / to_date (defaults: last 30 days up to today), capped at 366 days. */
export function readPeriod(sp: URLSearchParams, today: string, defaultDays = 30) {
  let to = isIsoDate(sp.get("to_date")) ? (sp.get("to_date") as string) : today;
  let from = isIsoDate(sp.get("from_date")) ? (sp.get("from_date") as string) : addDays(to, -(defaultDays - 1));
  if (from > to) [from, to] = [to, from];
  if (addDays(from, 366) < to) from = addDays(to, -366);
  return { from, to };
}
