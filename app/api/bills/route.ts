import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/middleware/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { callRpc } from "@/lib/supabase/rpc";
import { successResponse, errorResponse, ErrorCodes } from "@/lib/utils/response";
import { dbErrorResponse } from "@/lib/utils/rpc";
import { createBillSchema } from "@/lib/validations/bill";
import { computeBill } from "@/lib/billing/calc";
import { priceLines } from "@/lib/billing/pricing";
import { getClinicSettings } from "@/lib/clinic/settings";
import { isIsoDate } from "@/lib/utils/dates";
import { pageParams } from "@/lib/utils/pagination";

/**
 * GET /api/bills
 * Query: patient_id, payment_status, from_date, to_date, include_cancelled, page, per_page
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const sp = new URL(request.url).searchParams;
  const { page, perPage, from, to } = pageParams(sp);
  const db = createServiceClient();

  let query = db
    .from("bills")
    .select(
      `id, bill_number, patient_id, visit_id, bill_date, subtotal, discount_type, discount_value,
       discount_amount, total_amount, payment_status, is_cancelled, notes, created_at,
       patients(id, full_name, uhid, phone)`,
      { count: "exact" },
    )
    .order("bill_date", { ascending: false })
    .order("created_at", { ascending: false })
    .range(from, to);

  const patientId = sp.get("patient_id");
  const status = sp.get("payment_status");
  const fromDate = sp.get("from_date");
  const toDate = sp.get("to_date");

  if (patientId) query = query.eq("patient_id", patientId);
  if (status && ["paid", "partial", "due", "advance"].includes(status)) {
    query = query.eq("payment_status", status as "paid" | "partial" | "due" | "advance").eq("is_cancelled", false);
  }
  if (sp.get("include_cancelled") === "false") query = query.eq("is_cancelled", false);
  if (isIsoDate(fromDate)) query = query.gte("bill_date", fromDate);
  if (isIsoDate(toDate)) query = query.lte("bill_date", toDate);

  const { data, error, count } = await query;
  if (error) return dbErrorResponse(error, "Failed to fetch bills");

  return successResponse(data, { total: count ?? 0, page, per_page: perPage });
}

/**
 * POST /api/bills
 * Prices every line from the catalogue, computes totals with the shared
 * calculator, and persists bill + payments + treatments + stock atomically.
 */
export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, "Invalid JSON body", 400);
  }

  const parsed = createBillSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, "Validation failed", 422, parsed.error.flatten());
  }
  const input = parsed.data;
  const isDoctor = auth.profile.role === "doctor";
  const db = createServiceClient();

  const priced = await priceLines(db, input.items, { allowPriceOverride: isDoctor });
  if (!priced.ok) return errorResponse(ErrorCodes.VALIDATION_ERROR, priced.message, 422);

  const bill = computeBill(priced.items, input.discount_type, input.discount_value);

  if (!isDoctor && bill.discount_amount > 0) {
    const settings = await getClinicSettings();
    const max = Number(settings.max_frontdesk_discount ?? 0);
    if (bill.discount_percent > max + 1e-9) {
      return errorResponse(
        ErrorCodes.FORBIDDEN,
        `Front desk can give at most ${max}% discount (this bill is ${bill.discount_percent.toFixed(1)}%). Ask the doctor.`,
        403,
      );
    }
  }

  const paid = input.initial_payments.reduce((s, p) => s + p.amount, 0);
  if (Math.round(paid * 100) > Math.round(bill.total_amount * 100)) {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, "Initial payment is more than the bill total", 422);
  }

  // Package services become a treatment course: sessions = package days × quantity.
  const treatments = priced.items.flatMap((item, i) => {
    const f = priced.facts[i];
    if (item.item_type !== "service" || f.duration_type !== "package" || !f.package_days) return [];
    return [{
      service_id: item.item_id,
      service_name: item.name,
      package_days: f.package_days,
      sessions_total: f.package_days * item.quantity,
    }];
  });

  const stock = priced.items
    .filter((_, i) => priced.facts[i].track_stock)
    .map((item) => ({ item_type: item.item_type, item_id: item.item_id, quantity: item.quantity }));

  const { data, error } = await callRpc<{ bill: Record<string, unknown>; stock_warnings: string[] }>(db, "create_bill", {
    p_bill: {
      patient_id: input.patient_id,
      visit_id: input.visit_id ?? null,
      bill_date: input.bill_date ?? null,
      bill_items: bill.lines.map((l, i) => ({ ...l, is_package: priced.facts[i].duration_type === "package" })),
      subtotal: bill.subtotal,
      discount_type: input.discount_type,
      discount_value: input.discount_value,
      discount_amount: bill.discount_amount,
      gst_breakdown: bill.gst_breakdown,
      total_amount: bill.total_amount,
      notes: input.notes ?? null,
    },
    p_payments: input.initial_payments,
    p_treatments: treatments,
    p_stock: stock,
    p_actor: auth.userId,
  });

  if (error || !data) return dbErrorResponse(error, "Failed to create bill");

  return successResponse({ ...data.bill, stockWarnings: data.stock_warnings ?? [] }, undefined, 201);
}
