/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/middleware/auth";
import { createServiceClient } from "@/lib/supabase/server";
import {
  successResponse,
  errorResponse,
  ErrorCodes,
} from "@/lib/utils/response";

/**
 * GET /api/stock/transactions
 * Paginated stock transaction history
 * Query params: item_id, item_type, from_date, to_date, page, per_page
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const { searchParams } = new URL(request.url);
  const itemId = searchParams.get("item_id");
  const itemType = searchParams.get("item_type");
  const fromDate = searchParams.get("from_date");
  const toDate = searchParams.get("to_date");
  const page = parseInt(searchParams.get("page") ?? "1");
  const perPage = Math.min(parseInt(searchParams.get("per_page") ?? "50"), 100);
  const from = (page - 1) * perPage;
  const to = from + perPage - 1;

  const db = createServiceClient();

  let query = db
    .from("stock_transactions")
    .select(
      `
      id,
      item_type,
      item_id,
      item_name,
      transaction_type,
      quantity_change,
      quantity_before,
      quantity_after,
      bill_id,
      notes,
      performed_by,
      created_at,
      profiles:performed_by(full_name, role)
    `,
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .range(from, to);

  if (itemId) {
    if (!z.string().uuid().safeParse(itemId).success) {
      return errorResponse(
        ErrorCodes.VALIDATION_ERROR,
        "Invalid item_id format",
        400,
      );
    }
    query = query.eq("item_id", itemId);
  }

  if (itemType) {
    query = query.eq("item_type", itemType);
  }

  if (fromDate) {
    query = query.gte("created_at", fromDate);
  }

  if (toDate) {
    query = query.lte("created_at", toDate + "T23:59:59Z");
  }

  const { data, error, count } = await query;

  if (error) {
    console.error("Stock transactions fetch error:", error);
    return errorResponse(
      ErrorCodes.INTERNAL_ERROR,
      "Failed to fetch stock transactions",
      500,
    );
  }

  return successResponse(data, { total: count ?? 0, page, per_page: perPage });
}
