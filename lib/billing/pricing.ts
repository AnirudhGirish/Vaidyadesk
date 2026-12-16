/**
 * Server-side pricing: turns client line requests into priced items using the
 * catalogue, so totals never depend on prices sent by the browser.
 */
import type { createServiceClient } from "@/lib/supabase/server";
import type { PricedItem } from "@/lib/billing/calc";

type Db = ReturnType<typeof createServiceClient>;

export interface LineRequest {
  item_id: string;
  item_type: "service" | "medicine";
  quantity: number;
  unit_price?: number;
}

export interface CatalogueFacts {
  duration_type?: "single" | "package";
  package_days?: number | null;
  track_stock: boolean;
}

export type PricingResult =
  | { ok: true; items: PricedItem[]; facts: CatalogueFacts[] }
  | { ok: false; message: string };

export async function priceLines(
  db: Db,
  lines: LineRequest[],
  opts: { allowPriceOverride: boolean },
): Promise<PricingResult> {
  const serviceIds = [...new Set(lines.filter((l) => l.item_type === "service").map((l) => l.item_id))];
  const medicineIds = [...new Set(lines.filter((l) => l.item_type === "medicine").map((l) => l.item_id))];

  const [svc, med] = await Promise.all([
    serviceIds.length
      ? db.from("catalogue_services")
          .select("id, name, base_price, gst_applicable, gst_rate, is_active, duration_type, package_days, track_stock")
          .in("id", serviceIds)
      : Promise.resolve({ data: [], error: null }),
    medicineIds.length
      ? db.from("catalogue_medicines")
          .select("id, name, price_per_unit, gst_applicable, gst_rate, is_active, track_stock")
          .in("id", medicineIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (svc.error || med.error) return { ok: false, message: "Could not load catalogue prices" };

  type Row = {
    id: string; name: string; base_price?: number; price_per_unit?: number;
    gst_applicable: boolean; gst_rate: number; is_active: boolean;
    duration_type?: "single" | "package"; package_days?: number | null; track_stock: boolean;
  };
  const byId = new Map<string, Row>();
  for (const r of [...((svc.data ?? []) as Row[]), ...((med.data ?? []) as Row[])]) byId.set(r.id, r);

  const items: PricedItem[] = [];
  const facts: CatalogueFacts[] = [];
  for (const line of lines) {
    const row = byId.get(line.item_id);
    if (!row) return { ok: false, message: "One of the items is not in the catalogue" };
    if (!row.is_active) return { ok: false, message: `"${row.name}" is no longer active in the catalogue` };

    const listPrice = Number(line.item_type === "service" ? row.base_price : row.price_per_unit) || 0;
    const unitPrice = opts.allowPriceOverride && line.unit_price !== undefined ? line.unit_price : listPrice;

    items.push({
      item_id: row.id,
      item_type: line.item_type,
      name: row.name,
      quantity: line.quantity,
      unit_price: unitPrice,
      gst_applicable: Boolean(row.gst_applicable),
      gst_rate: row.gst_applicable ? Number(row.gst_rate) : 0,
    });
    facts.push({ duration_type: row.duration_type, package_days: row.package_days, track_stock: row.track_stock });
  }
  return { ok: true, items, facts };
}
