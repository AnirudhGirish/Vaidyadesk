import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/middleware/auth";
import { requireRole } from "@/lib/middleware/role";
import { createServiceClient } from "@/lib/supabase/server";
import { successResponse, errorResponse, ErrorCodes } from "@/lib/utils/response";
import { clinicToday } from "@/lib/clinic/settings";
import { readPeriod } from "@/lib/reports/period";
import { billsInPeriod, paymentsInPeriod, signedAmount } from "@/lib/reports/finance";

type Row = { date: string; totalBilled: number; totalCollected: number; billCount: number };

/**
 * GET /api/reports/revenue — billed vs collected per day or month (doctor only).
 * Query: from_date, to_date, group_by (day|month)
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;
  const forbidden = requireRole(auth, "doctor");
  if (forbidden) return forbidden;

  const sp = new URL(request.url).searchParams;
  const { from, to } = readPeriod(sp, await clinicToday());
  const key = sp.get("group_by") === "month" ? (d: string) => d.slice(0, 7) : (d: string) => d;
  const db = createServiceClient();

  try {
    const [bills, payments] = await Promise.all([billsInPeriod(db, from, to), paymentsInPeriod(db, from, to)]);
    const rows: Record<string, Row> = {};
    const row = (k: string) => (rows[k] ??= { date: k, totalBilled: 0, totalCollected: 0, billCount: 0 });
    for (const b of bills) {
      const r = row(key(b.bill_date));
      r.totalBilled += Number(b.total_amount);
      r.billCount += 1;
    }
    for (const p of payments) row(key(p.payment_date)).totalCollected += signedAmount(p);

    const breakdown = Object.values(rows)
      .map((r) => ({ ...r, totalBilled: Math.round(r.totalBilled * 100) / 100, totalCollected: Math.round(r.totalCollected * 100) / 100 }))
      .sort((a, b) => a.date.localeCompare(b.date));
    const summary = breakdown.reduce(
      (acc, r) => ({
        totalBilled: acc.totalBilled + r.totalBilled,
        totalCollected: acc.totalCollected + r.totalCollected,
        billCount: acc.billCount + r.billCount,
      }),
      { totalBilled: 0, totalCollected: 0, billCount: 0 },
    );
    return successResponse({ summary, breakdown, period: { from_date: from, to_date: to } });
  } catch (e) {
    console.error("Revenue report error:", e);
    return errorResponse(ErrorCodes.INTERNAL_ERROR, "Failed to fetch revenue data", 500);
  }
}
