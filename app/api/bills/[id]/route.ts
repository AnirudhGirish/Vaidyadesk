import { NextRequest } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/middleware/auth";
import { requireRole } from "@/lib/middleware/role";
import { createServiceClient } from "@/lib/supabase/server";
import { callRpc } from "@/lib/supabase/rpc";
import { successResponse, errorResponse, ErrorCodes } from "@/lib/utils/response";
import { dbErrorResponse } from "@/lib/utils/rpc";
import { updateBillSchema } from "@/lib/validations/bill";
import { amountPaid, computeBill, type PricedItem } from "@/lib/billing/calc";
import type { Bill, Payment } from "@/types/database";

interface RouteParams {
  params: Promise<{ id: string }>;
}

/** GET /api/bills/[id] — bill with patient, payments and amount paid. */
export async function GET(_request: NextRequest, { params }: RouteParams) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, "Invalid ID format", 400);
  }
  const db = createServiceClient();

  const [{ data: bill, error }, { data: payments }] = await Promise.all([
    db.from("bills")
      .select("*, patients(id, full_name, uhid, phone, email, address, date_of_birth, gender)")
      .eq("id", id)
      .single(),
    db.from("payments").select("*").eq("bill_id", id).order("created_at", { ascending: true }),
  ]);

  if (error || !bill) return errorResponse(ErrorCodes.NOT_FOUND, "Bill not found", 404);

  const list = (payments ?? []) as Payment[];
  return successResponse({ ...(bill as object), payments: list, amount_paid: amountPaid(list) });
}

/** PUT /api/bills/[id] — doctor edits discount / notes; totals recomputed server-side. */
export async function PUT(request: NextRequest, { params }: RouteParams) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;
  const forbidden = requireRole(auth, "doctor");
  if (forbidden) return forbidden;

  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, "Invalid ID format", 400);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, "Invalid JSON body", 400);
  }
  const parsed = updateBillSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, "Validation failed", 422, parsed.error.flatten());
  }

  const db = createServiceClient();
  const { data: current, error: fetchError } = await db.from("bills").select("*").eq("id", id).single();
  if (fetchError || !current) return errorResponse(ErrorCodes.NOT_FOUND, "Bill not found", 404);
  const bill = current as Bill;

  const fields: Record<string, unknown> = {};
  if (parsed.data.notes !== undefined) fields.notes = parsed.data.notes;

  if (parsed.data.discount_type !== undefined || parsed.data.discount_value !== undefined) {
    const type = parsed.data.discount_type ?? bill.discount_type;
    const value = type === "none" ? 0 : (parsed.data.discount_value ?? Number(bill.discount_value));
    const items: PricedItem[] = (bill.bill_items ?? []).map((it) => ({
      item_id: it.item_id,
      item_type: it.item_type,
      name: it.name,
      quantity: Number(it.quantity),
      unit_price: Number(it.unit_price),
      gst_applicable: Boolean(it.gst_applicable),
      gst_rate: Number(it.gst_rate),
    }));
    const c = computeBill(items, type, value);
    Object.assign(fields, {
      discount_type: type,
      discount_value: value,
      discount_amount: c.discount_amount,
      total_amount: c.total_amount,
      gst_breakdown: c.gst_breakdown,
      // Keep each line's discount share and GST in step with the new discount.
      bill_items: c.lines.map((l, i) => ({ ...(bill.bill_items ?? [])[i], ...l })),
    });
  }

  if (Object.keys(fields).length === 0) {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, "Nothing to update", 422);
  }

  const { data, error } = await callRpc<Bill>(db, "update_bill", { p_bill_id: id, p_fields: fields, p_actor: auth.userId });
  if (error || !data) return dbErrorResponse(error, "Failed to update bill");
  return successResponse(data);
}
