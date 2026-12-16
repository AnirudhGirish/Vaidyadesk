/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/middleware/auth";
import { createServiceClient } from "@/lib/supabase/server";
import {
  successResponse,
  errorResponse,
  ErrorCodes,
} from "@/lib/utils/response";
import { stockAddSchema } from "@/lib/validations/catalogue";

/**
 * POST /api/stock/add
 * Add incoming stock for a tracked item
 * Body: { item_type, item_id, quantity, notes }
 * Auth: any staff (doctor or frontdesk)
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

  const result = stockAddSchema.safeParse(body);
  if (!result.success) {
    return errorResponse(
      ErrorCodes.VALIDATION_ERROR,
      "Validation failed",
      422,
      result.error.flatten(),
    );
  }

  const db = createServiceClient();

  const { data: stockResult, error: stockError } = await (db as any).rpc(
    "add_stock",
    {
      p_item_type: result.data.item_type,
      p_item_id: result.data.item_id,
      p_quantity: result.data.quantity,
      p_notes: result.data.notes ?? null,
      p_performed_by: auth.userId,
    },
  );

  if (stockError) {
    console.error("Stock add error:", stockError);
    return errorResponse(
      ErrorCodes.INTERNAL_ERROR,
      "Failed to add stock",
      500,
    );
  }

  if (!stockResult?.success) {
    return errorResponse(
      ErrorCodes.VALIDATION_ERROR,
      stockResult?.error ?? "Failed to add stock",
      400,
    );
  }

  return successResponse(
    {
      item_name: stockResult.item_name,
      new_stock: stockResult.new_stock,
      quantity_added: result.data.quantity,
    },
    undefined,
    201,
  );
}
