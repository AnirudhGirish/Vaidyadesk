import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/middleware/auth";
import { requireRole } from "@/lib/middleware/role";
import { createServiceClient } from "@/lib/supabase/server";
import { successResponse, errorResponse, ErrorCodes } from "@/lib/utils/response";
import { getClinicSettings } from "@/lib/clinic/settings";
import { dateRange, startOfDayUtc, addDays, todayInTz } from "@/lib/utils/dates";
import { readPeriod } from "@/lib/reports/period";
import {
  billsInPeriod, paymentsInPeriod, collectedTotal, collectedByDay, collectedByMode, openDues, topItems,
} from "@/lib/reports/finance";

/**
 * GET /api/reports — summary for the Reports page (doctor only).
 * Revenue is cash collected (net of refunds) by payment date.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;
  const forbidden = requireRole(auth, "doctor");
  if (forbidden) return forbidden;

  const settings = await getClinicSettings();
  const tz = settings.timezone;
  const { from, to } = readPeriod(new URL(request.url).searchParams, todayInTz(tz));
  const db = createServiceClient();

  try {
    const [bills, payments, dues, patients, visits] = await Promise.all([
      billsInPeriod(db, from, to),
      paymentsInPeriod(db, from, to),
      openDues(db),
      db.from("patients").select("id", { count: "exact", head: true })
        .gte("created_at", startOfDayUtc(from, tz))
        .lt("created_at", startOfDayUtc(addDays(to, 1), tz)),
      db.from("visits").select("status").gte("visit_date", from).lte("visit_date", to).limit(20000),
    ]);

    const byDay = collectedByDay(payments);
    const totalCollected = collectedTotal(payments);
    const totalBilled = Math.round(bills.reduce((s, b) => s + Number(b.total_amount), 0) * 100) / 100;
    const visitRows = (visits.data ?? []) as Array<{ status: string }>;

    return successResponse({
      revenue_by_day: dateRange(from, to).map((date) => ({ date, total: byDay[date] ?? 0 })),
      total_revenue: totalCollected,
      total_billed: totalBilled,
      collected_by_mode: collectedByMode(payments),
      total_patients: patients.count ?? 0,
      total_bills: bills.length,
      avg_bill: bills.length ? Math.round((totalBilled / bills.length) * 100) / 100 : 0,
      due_amount: Math.round(dues.reduce((s, d) => s + d.dueAmount, 0) * 100) / 100,
      due_bills: dues.length,
      total_visits: visitRows.filter((v) => v.status !== "cancelled").length,
      completed_visits: visitRows.filter((v) => v.status === "completed").length,
      top_services: topItems(bills),
      period: { from_date: from, to_date: to },
    });
  } catch (e) {
    console.error("Reports summary error:", e);
    return errorResponse(ErrorCodes.INTERNAL_ERROR, "Failed to build report", 500);
  }
}
