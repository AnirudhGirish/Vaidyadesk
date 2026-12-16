import { createServiceClient } from "@/lib/supabase/server";
import { collectedTotal, paymentsInPeriod } from "@/lib/reports/finance";

/** Headline numbers for the dashboards (callers must already be authenticated). */
export async function todayFigures(today: string) {
  const db = createServiceClient();
  const [payments, patients, openBills] = await Promise.all([
    paymentsInPeriod(db, today, today).catch(() => []),
    db.from("patients").select("id", { count: "exact", head: true }).eq("is_active", true),
    db.from("bills").select("id", { count: "exact", head: true })
      .eq("bill_date", today).eq("is_cancelled", false).in("payment_status", ["due", "partial"]),
  ]);
  return {
    collection: collectedTotal(payments),
    totalPatients: patients.count ?? 0,
    openBillsToday: openBills.count ?? 0,
  };
}

/** Hour of day (0–23) in the clinic's timezone. */
export function hourInTz(tz: string, now = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hourCycle: "h23" }).format(now));
}
