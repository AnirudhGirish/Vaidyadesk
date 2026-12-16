import { describe, expect, it } from "vitest";
import { amountPaid, computeBill, paymentStatus, type PricedItem } from "./calc";

const pkg: PricedItem = {
  item_id: "s1", item_type: "service", name: "Abhyanga", quantity: 1,
  unit_price: 1000, gst_applicable: true, gst_rate: 18,
};
const med: PricedItem = {
  item_id: "m1", item_type: "medicine", name: "Triphala", quantity: 3,
  unit_price: 100, gst_applicable: false, gst_rate: 0,
};

describe("computeBill", () => {
  it("applies GST per line with no discount", () => {
    const b = computeBill([pkg, med], "none", 0);
    expect(b.subtotal).toBe(1300);
    expect(b.gst_amount).toBe(180);
    expect(b.total_amount).toBe(1480);
    expect(b.gst_breakdown).toEqual([{ rate: 18, taxable_amount: 1000, gst_amount: 180, cgst: 90, sgst: 90 }]);
  });

  it("charges GST on the discounted value (percentage)", () => {
    const b = computeBill([pkg, med], "percentage", 10);
    expect(b.discount_amount).toBe(130);
    expect(b.taxable_amount).toBe(1170);
    // Package taxable = 1000 - 100 = 900 → GST 162
    expect(b.gst_breakdown[0]).toMatchObject({ taxable_amount: 900, gst_amount: 162 });
    expect(b.total_amount).toBe(1332);
  });

  it("invoice rows always reconcile: subtotal − discount + GST = total", () => {
    const items: PricedItem[] = [
      { ...pkg, unit_price: 333.33, quantity: 3, gst_rate: 12 },
      { ...med, unit_price: 47.5, quantity: 7, gst_applicable: true, gst_rate: 5 },
      { ...pkg, item_id: "s2", unit_price: 1999.99, gst_rate: 18 },
    ];
    for (const [type, value] of [["flat", 123.45], ["percentage", 7.5], ["none", 0]] as const) {
      const b = computeBill(items, type, value);
      const sum = (xs: number[]) => Math.round(xs.reduce((a, c) => a + c * 100, 0));
      expect(Math.round((b.subtotal - b.discount_amount + b.gst_amount) * 100)).toBe(Math.round(b.total_amount * 100));
      expect(sum(b.lines.map((l) => l.discount_share))).toBe(Math.round(b.discount_amount * 100));
      expect(sum(b.lines.map((l) => l.line_total))).toBe(Math.round(b.total_amount * 100));
      expect(sum(b.gst_breakdown.map((g) => g.gst_amount))).toBe(Math.round(b.gst_amount * 100));
      for (const g of b.gst_breakdown) expect(Math.round((g.cgst + g.sgst) * 100)).toBe(Math.round(g.gst_amount * 100));
    }
  });

  it("caps a flat discount at the subtotal and percentage at 100", () => {
    expect(computeBill([med], "flat", 10_000).total_amount).toBe(0);
    expect(computeBill([med], "percentage", 150).total_amount).toBe(0);
  });

  it("reports the effective discount percent for limit checks", () => {
    expect(computeBill([med], "flat", 30).discount_percent).toBeCloseTo(10);
  });
});

describe("payments", () => {
  it("subtracts refunds", () => {
    expect(amountPaid([{ amount: 500, payment_type: "payment" }, { amount: "100", payment_type: "refund" }])).toBe(400);
  });
  it("derives status", () => {
    expect(paymentStatus(100, 0)).toBe("due");
    expect(paymentStatus(100, 40)).toBe("partial");
    expect(paymentStatus(100, 100)).toBe("paid");
    expect(paymentStatus(100, 120)).toBe("advance");
  });
});
