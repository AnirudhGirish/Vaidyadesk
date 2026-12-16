/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/middleware/auth";
import { createServiceClient } from "@/lib/supabase/server";
import {
  successResponse,
  errorResponse,
  ErrorCodes,
} from "@/lib/utils/response";

/**
 * GET /api/stock
 * List all tracked items with current stock levels
 * Query params: item_type (medicine|service|all), low_stock (boolean)
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const { searchParams } = new URL(request.url);
  const itemType = searchParams.get("item_type") ?? "all";
  const lowStockOnly = searchParams.get("low_stock") === "true";

  const db = createServiceClient();

  type StockItem = {
    id: string;
    name: string;
    item_type: "medicine" | "service";
    current_stock: number;
    low_stock_threshold: number;
    unit: string;
    track_stock: boolean;
    is_active: boolean;
  };

  const results: StockItem[] = [];

  // Fetch medicines
  if (itemType === "all" || itemType === "medicine") {
    let query = db
      .from("catalogue_medicines")
      .select(
        "id, name, current_stock, low_stock_threshold, unit, track_stock, is_active",
      )
      .eq("track_stock", true)
      .eq("is_active", true)
      .order("name");

    if (lowStockOnly) {
      // Filter where current_stock <= low_stock_threshold
      query = query.filter(
        "current_stock",
        "lte",
        "low_stock_threshold" as any,
      );
    }

    const { data } = await query;
    if (data) {
      results.push(
        ...(data as any[]).map((m) => ({
          ...m,
          item_type: "medicine" as const,
        })),
      );
    }
  }

  // Fetch services (only tracked ones)
  if (itemType === "all" || itemType === "service") {
    let query = db
      .from("catalogue_services")
      .select(
        "id, name, current_stock, low_stock_threshold, unit, track_stock, is_active",
      )
      .eq("track_stock", true)
      .eq("is_active", true)
      .order("name");

    if (lowStockOnly) {
      query = query.filter(
        "current_stock",
        "lte",
        "low_stock_threshold" as any,
      );
    }

    const { data } = await query;
    if (data) {
      results.push(
        ...(data as any[]).map((s) => ({
          ...s,
          item_type: "service" as const,
        })),
      );
    }
  }

  // If low_stock filter, do it client-side for cross-column comparison
  const finalResults = lowStockOnly
    ? results.filter((r) => r.current_stock <= r.low_stock_threshold)
    : results;

  return successResponse(finalResults);
}
