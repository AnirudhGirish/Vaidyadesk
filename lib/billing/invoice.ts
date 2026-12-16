/**
 * Read-only view of a saved bill for screen and print.
 * Uses stored values only: an invoice must show what was issued, never a
 * recalculation with today's prices or rules.
 */
import { amountPaid } from "@/lib/billing/calc";

const r2 = (n: number) => Math.round(n * 100) / 100;

export interface StoredBillItem {
  name: string;
  item_type: string;
  quantity: number;
  unit_price: number;
  gst_applicable: boolean;
  gst_rate: number;
  line_subtotal?: number;
  gst_amount?: number;
  line_total?: number;
}

export interface StoredPayment {
  amount: number;
  payment_type: string;
}

export interface InvoiceView {
  rows: Array<{ name: string; type: string; qty: number; rate: number; amount: number; gstRate: number | null }>;
  subtotal: number;
  discount: number;
  discountLabel: string;
  taxable: number;
  gstRows: Array<{ rate: number; taxable: number; cgst: number; sgst: number; gst: number }>;
  gstTotal: number;
  total: number;
  paid: number;
  refunded: number;
  balance: number;
}

export function invoiceView(
  bill: {
    bill_items: StoredBillItem[] | null;
    subtotal: number;
    discount_type: string;
    discount_value: number;
    discount_amount: number;
    total_amount: number;
    gst_breakdown?: unknown;
  },
  payments: StoredPayment[],
): InvoiceView {
  const rows = (bill.bill_items ?? []).map((it) => ({
    name: it.name,
    type: it.item_type,
    qty: Number(it.quantity),
    rate: Number(it.unit_price),
    amount: r2(it.line_subtotal ?? Number(it.quantity) * Number(it.unit_price)),
    gstRate: it.gst_applicable ? Number(it.gst_rate) : null,
  }));

  const breakdown = Array.isArray(bill.gst_breakdown)
    ? (bill.gst_breakdown as Array<{ rate: number; taxable_amount: number; gst_amount: number; cgst?: number; sgst?: number }>)
    : [];
  const gstRows = breakdown
    .filter((g) => Number(g.gst_amount) > 0)
    .map((g) => {
      const gst = Number(g.gst_amount);
      const cgst = g.cgst ?? r2(gst / 2);
      return { rate: Number(g.rate), taxable: Number(g.taxable_amount), cgst, sgst: g.sgst ?? r2(gst - cgst), gst };
    });
  const gstTotal = r2(gstRows.reduce((s, g) => s + g.gst, 0));

  const subtotal = Number(bill.subtotal);
  const discount = Number(bill.discount_amount);
  const total = Number(bill.total_amount);
  const paid = amountPaid(payments);
  const refunded = r2(payments.filter((p) => p.payment_type === "refund").reduce((s, p) => s + Number(p.amount), 0));

  return {
    rows,
    subtotal,
    discount,
    discountLabel:
      bill.discount_type === "percentage" ? `Discount (${Number(bill.discount_value)}%)` : "Discount",
    taxable: r2(subtotal - discount),
    gstRows,
    gstTotal,
    total,
    paid,
    refunded,
    balance: r2(Math.max(0, total - paid)),
  };
}
