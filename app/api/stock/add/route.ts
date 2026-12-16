import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/middleware/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { callRpc } from "@/lib/supabase/rpc";
import { successResponse, errorResponse, ErrorCodes } from "@/lib/utils/response";
import { dbErrorResponse } from "@/lib/utils/rpc";
import { stockAddSchema } from "@/lib/validations/catalogue";

/** POST /api/stock/add — receive stock for a tracked item (any staff). */
export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, "Invalid JSON body", 400);
  }
  const result = stockAddSchema.safeParse(body);
  if (!result.success) {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, "Validation failed", 422, result.error.flatten());
  }

  const db = createServiceClient();
  const { data, error } = await callRpc<{ item_name: string; quantity_after: number }>(db, "stock_add", {
    p_item_type: result.data.item_type,
    p_item_id: result.data.item_id,
    p_quantity: result.data.quantity,
    p_notes: result.data.notes ?? null,
    p_actor: auth.userId,
  });
  if (error || !data) return dbErrorResponse(error, "Failed to add stock");

  return successResponse(
    { item_name: data.item_name, new_stock: data.quantity_after, quantity_added: result.data.quantity },
    undefined,
    201,
  );
}
