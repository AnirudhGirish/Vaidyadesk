/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/middleware/auth";
import { requireRole } from "@/lib/middleware/role";
import { createServiceClient } from "@/lib/supabase/server";
import {
  successResponse,
  errorResponse,
  ErrorCodes,
} from "@/lib/utils/response";
import { stockAdjustSchema } from "@/lib/validations/catalogue";

/**
 * PUT /api/stock/adjust
 * Manually adjust stock to an exact quantity (doctor only)
 * Body: { item_type, item_id, new_quantity, notes }
 */
export async function PUT(request: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  // Only doctor can make stock adjustments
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
    return errorResponse(
      ErrorCodes.VALIDATION_ERROR,
      "Validation failed",
      422,
      result.error.flatten(),
    );
  }

  const { item_type, item_id, new_quantity, notes } = result.data;

  const db = createServiceClient();

  // Get current stock
  const table =
    item_type === "medicine" ? "catalogue_medicines" : "catalogue_services";

  const { data: item, error: fetchError } = await db
    .from(table)
    .select("id, name, current_stock, track_stock")
    .eq("id", item_id)
    .single();

  if (fetchError || !item) {
    return errorResponse(ErrorCodes.NOT_FOUND, "Item not found", 404);
  }

  const itemData = item as {
    id: string;
    name: string;
    current_stock: number;
    track_stock: boolean;
  };

  if (!itemData.track_stock) {
    return errorResponse(
      ErrorCodes.VALIDATION_ERROR,
      "Stock tracking not enabled for this item",
      400,
    );
  }

  const quantityBefore = itemData.current_stock;
  const quantityChange = new_quantity - quantityBefore;

  // Update stock
  const { error: updateError } = await db
    .from(table)
    .update({ current_stock: new_quantity } as never)
    .eq("id", item_id);

  if (updateError) {
    console.error("Stock adjust error:", updateError);
    return errorResponse(
      ErrorCodes.INTERNAL_ERROR,
      "Failed to adjust stock",
      500,
    );
  }

  // Record adjustment transaction
  const { error: txError } = await db
    .from("stock_transactions")
    .insert({
      item_type,
      item_id,
      item_name: itemData.name,
      transaction_type: "adjustment",
      quantity_change: quantityChange,
      quantity_before: quantityBefore,
      quantity_after: new_quantity,
      notes,
      performed_by: auth.userId,
    } as never);

  if (txError) {
    console.error("Stock transaction log error:", txError);
    // Stock was updated but transaction log failed — not fatal
  }

  return successResponse({
    item_name: itemData.name,
    quantity_before: quantityBefore,
    quantity_after: new_quantity,
    quantity_change: quantityChange,
  });
}
