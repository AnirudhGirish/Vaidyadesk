import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/middleware/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { callRpc } from "@/lib/supabase/rpc";
import { successResponse, errorResponse, ErrorCodes } from "@/lib/utils/response";
import { dbErrorResponse } from "@/lib/utils/rpc";
import { addPaymentSchema } from "@/lib/validations/payment";
import { isIsoDate } from "@/lib/utils/dates";
import { pageParams } from "@/lib/utils/pagination";

/**
 * GET /api/payments
 * Query: bill_id, patient_id, from_date, to_date, page, per_page
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const sp = new URL(request.url).searchParams;
  const { page, perPage, from, to } = pageParams(sp);
  const db = createServiceClient();

  let query = db
    .from("payments")
    .select(
      `id, bill_id, patient_id, payment_date, amount, payment_mode, reference_number, payment_type, notes, created_at,
       bills(bill_number, total_amount, payment_status), patients(id, full_name, uhid)`,
      { count: "exact" },
    )
    .order("payment_date", { ascending: false })
    .order("created_at", { ascending: false })
    .range(from, to);

  const billId = sp.get("bill_id");
  const patientId = sp.get("patient_id");
  const fromDate = sp.get("from_date");
  const toDate = sp.get("to_date");
  if (billId) query = query.eq("bill_id", billId);
  if (patientId) query = query.eq("patient_id", patientId);
  if (isIsoDate(fromDate)) query = query.gte("payment_date", fromDate);
  if (isIsoDate(toDate)) query = query.lte("payment_date", toDate);

  const { data, error, count } = await query;
  if (error) return dbErrorResponse(error, "Failed to fetch payments");
  return successResponse(data, { total: count ?? 0, page, per_page: perPage });
}

/**
 * POST /api/payments — record a payment, advance or refund against a bill.
 * Balance checks, status recomputation and audit happen atomically in the DB.
 * Refunds are doctor-only.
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

  const parsed = addPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, "Validation failed", 422, parsed.error.flatten());
  }
  const p = parsed.data;

  if (p.payment_type === "refund" && auth.profile.role !== "doctor") {
    return errorResponse(ErrorCodes.FORBIDDEN, "Only the doctor can issue refunds", 403);
  }

  const db = createServiceClient();
  const { data, error } = await callRpc<{ payment: Record<string, unknown>; payment_status: string; amount_paid: number }>(
    db,
    "record_payment",
    {
      p_bill_id: p.bill_id,
      p_amount: p.amount,
      p_mode: p.payment_mode,
      p_reference: p.reference_number ?? null,
      p_type: p.payment_type,
      p_notes: p.notes ?? null,
      p_actor: auth.userId,
    },
  );
  if (error || !data) return dbErrorResponse(error, "Failed to record payment");

  return successResponse({ ...data.payment, payment_status: data.payment_status, amount_paid: data.amount_paid }, undefined, 201);
}
