import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/middleware/auth";
import { requireRole } from "@/lib/middleware/role";
import { createServiceClient } from "@/lib/supabase/server";
import { successResponse, errorResponse, ErrorCodes } from "@/lib/utils/response";
import { openDues } from "@/lib/reports/finance";

/** GET /api/reports/dues — outstanding balances (doctor only). Query: min_amount */
export async function GET(request: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;
  const forbidden = requireRole(auth, "doctor");
  if (forbidden) return forbidden;

  const minAmount = Math.max(0, parseFloat(new URL(request.url).searchParams.get("min_amount") ?? "0") || 0);
  try {
    const dues = (await openDues(createServiceClient())).filter((d) => d.dueAmount > minAmount);
    const oldest = dues.reduce<(typeof dues)[number] | null>((o, d) => (!o || d.billDate < o.billDate ? d : o), null);
    return successResponse({
      totalDues: Math.round(dues.reduce((s, d) => s + d.dueAmount, 0) * 100) / 100,
      totalBills: dues.length,
      oldestDue: oldest,
      dues,
    });
  } catch (e) {
    console.error("Dues report error:", e);
    return errorResponse(ErrorCodes.INTERNAL_ERROR, "Failed to fetch dues data", 500);
  }
}
