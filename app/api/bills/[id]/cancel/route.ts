import { NextRequest } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/middleware/auth";
import { requireRole } from "@/lib/middleware/role";
import { createServiceClient } from "@/lib/supabase/server";
import { callRpc } from "@/lib/supabase/rpc";
import { successResponse, errorResponse, ErrorCodes } from "@/lib/utils/response";
import { dbErrorResponse } from "@/lib/utils/rpc";
import { cancelBillSchema } from "@/lib/validations/bill";

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * POST /api/bills/[id]/cancel — doctor only.
 * Tax invoices are never deleted. Cancelling restores stock and cancels
 * unused treatment courses; any money received must be refunded first.
 */
export async function POST(request: NextRequest, { params }: RouteParams) {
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
  const parsed = cancelBillSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, parsed.error.issues[0]?.message ?? "Validation failed", 422);
  }

  const db = createServiceClient();
  const { data, error } = await callRpc(db, "cancel_bill", {
    p_bill_id: id,
    p_reason: parsed.data.reason,
    p_actor: auth.userId,
  });
  if (error || !data) return dbErrorResponse(error, "Failed to cancel bill");
  return successResponse(data);
}
