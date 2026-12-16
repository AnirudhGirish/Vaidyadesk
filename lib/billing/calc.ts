/**
 * Bill calculator — the single source of truth for invoice maths.
 *
 * Used by the billing screen (live preview) and by the API (authoritative
 * totals), so the amount a user sees is exactly the amount that is saved.
 *
 * Rules (Indian GST practice for a pre-supply discount shown on the invoice):
 *   1. line_subtotal = quantity × unit_price
 *   2. The bill discount is applied to the pre-tax subtotal and allocated to
 *      lines in proportion to their subtotal (largest-remainder, exact to the paisa).
 *   3. GST is charged on each line's discounted taxable value.
 *   4. total = taxable value + GST. CGST/SGST are each half of GST.
 *
 * All arithmetic is done in integer paise to avoid floating-point drift.
 */

export type DiscountType = "none" | "flat" | "percentage";

export interface PricedItem {
  item_id: string;
  item_type: "service" | "medicine";
  name: string;
  quantity: number;
  unit_price: number;
  gst_applicable: boolean;
  gst_rate: number;
}

export interface ComputedLine extends PricedItem {
  line_subtotal: number;
  discount_share: number;
  taxable_amount: number;
  gst_amount: number;
  line_total: number;
}

export interface GstRateBreakdown {
  rate: number;
  taxable_amount: number;
  gst_amount: number;
  cgst: number;
  sgst: number;
}

export interface BillComputation {
  lines: ComputedLine[];
  subtotal: number;
  discount_amount: number;
  /** Effective discount as a percentage of the subtotal (0–100). */
  discount_percent: number;
  taxable_amount: number;
  gst_amount: number;
  total_amount: number;
  gst_breakdown: GstRateBreakdown[];
}

const toPaise = (rupees: number) => Math.round((Number(rupees) || 0) * 100);
const toRupees = (paise: number) => paise / 100;

/** Splits `total` paise across `weights` so the parts sum exactly to `total`. */
function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (total === 0 || sum === 0) return weights.map(() => 0);
  const raw = weights.map((w) => (total * w) / sum);
  const floors = raw.map(Math.floor);
  let remainder = total - floors.reduce((a, b) => a + b, 0);
  const order = raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (remainder <= 0) break;
    floors[i] += 1;
    remainder -= 1;
  }
  return floors;
}

export function computeBill(
  items: PricedItem[],
  discountType: DiscountType,
  discountValue: number,
): BillComputation {
  const subs = items.map((it) => toPaise(it.quantity * it.unit_price));
  const subtotal = subs.reduce((a, b) => a + b, 0);

  let discount = 0;
  if (discountType === "flat") {
    discount = Math.min(toPaise(discountValue), subtotal);
  } else if (discountType === "percentage") {
    const pct = Math.min(Math.max(Number(discountValue) || 0, 0), 100);
    discount = Math.round((subtotal * pct) / 100);
  }
  discount = Math.max(0, discount);

  const shares = allocate(discount, subs);

  const lines: ComputedLine[] = items.map((it, i) => {
    const taxable = subs[i] - shares[i];
    const gst = it.gst_applicable ? Math.round((taxable * Number(it.gst_rate)) / 100) : 0;
    return {
      ...it,
      line_subtotal: toRupees(subs[i]),
      discount_share: toRupees(shares[i]),
      taxable_amount: toRupees(taxable),
      gst_amount: toRupees(gst),
      line_total: toRupees(taxable + gst),
    };
  });

  const byRate = new Map<number, { taxable: number; gst: number }>();
  items.forEach((it, i) => {
    if (!it.gst_applicable) return;
    const rate = Number(it.gst_rate);
    const g = byRate.get(rate) ?? { taxable: 0, gst: 0 };
    g.taxable += subs[i] - shares[i];
    g.gst += toPaise(lines[i].gst_amount);
    byRate.set(rate, g);
  });

  const gst_breakdown = [...byRate.entries()]
    .sort(([a], [b]) => a - b)
    .map(([rate, g]) => {
      const cgst = Math.floor(g.gst / 2);
      return {
        rate,
        taxable_amount: toRupees(g.taxable),
        gst_amount: toRupees(g.gst),
        cgst: toRupees(cgst),
        sgst: toRupees(g.gst - cgst),
      };
    });

  const gstTotal = lines.reduce((a, l) => a + toPaise(l.gst_amount), 0);
  const taxable = subtotal - discount;

  return {
    lines,
    subtotal: toRupees(subtotal),
    discount_amount: toRupees(discount),
    discount_percent: subtotal === 0 ? 0 : (discount / subtotal) * 100,
    taxable_amount: toRupees(taxable),
    gst_amount: toRupees(gstTotal),
    total_amount: toRupees(taxable + gstTotal),
    gst_breakdown,
  };
}

/** Amount paid on a bill: payments and advances minus refunds. */
export function amountPaid(payments: Array<{ amount: number | string; payment_type?: string | null }>): number {
  const paise = payments.reduce(
    (sum, p) => sum + (p.payment_type === "refund" ? -1 : 1) * toPaise(Number(p.amount)),
    0,
  );
  return toRupees(paise);
}

export function paymentStatus(total: number, paid: number): "paid" | "partial" | "due" | "advance" {
  const t = toPaise(total);
  const p = toPaise(paid);
  if (p <= 0) return "due";
  if (p > t) return "advance";
  if (p === t) return "paid";
  return "partial";
}
