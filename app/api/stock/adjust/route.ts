import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/middleware/auth";
import { requireRole } from "@/lib/middleware/role";
import { createServiceClient } from "@/lib/supabase/server";
import { callRpc } from "@/lib/supabase/rpc";
import { successResponse, errorResponse, ErrorCodes } from "@/lib/utils/response";
import { dbErrorResponse } from "@/lib/utils/rpc";
import { stockAdjustSchema } from "@/lib/validations/catalogue";

/** PUT /api/stock/adjust — set an exact stock count after a recount (doctor only). */
export async function PUT(request: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;
  const forbidden = requireRole(auth, "doctor");
  if (forbidden) return forbidden;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, "Invalid JSON body", 400);
  }
  const result = stockAdjustSchema.safeParse(body);
  if (!result.success) {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, "Validation failed", 422, result.error.flatten());
  }

  const db = createServiceClient();
  const { data, error } = await callRpc<{ item_name: string; quantity_before: number; quantity_after: number }>(
    db,
    "stock_adjust",
    {
      p_item_type: result.data.item_type,
      p_item_id: result.data.item_id,
      p_new_quantity: result.data.new_quantity,
      p_notes: result.data.notes,
      p_actor: auth.userId,
    },
  );
  if (error || !data) return dbErrorResponse(error, "Failed to adjust stock");

  return successResponse({
    item_name: data.item_name,
    quantity_before: data.quantity_before,
    quantity_after: data.quantity_after,
    quantity_change: data.quantity_after - data.quantity_before,
  });
}
