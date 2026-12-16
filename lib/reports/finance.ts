/**
 * Financial figures shared by reports and dashboards.
 *
 *   billed     = total of non-cancelled bills dated in the period
 *   collected  = cash received in the period (payments + advances − refunds),
 *                by payment date — what actually reached the clinic
 *   dues       = balance still owed on every open, non-cancelled bill (all time)
 */
import type { createServiceClient } from "@/lib/supabase/server";
import { amountPaid } from "@/lib/billing/calc";

type Db = ReturnType<typeof createServiceClient>;

const r2 = (n: number) => Math.round(n * 100) / 100;

export interface PeriodBill {
  id: string;
  bill_date: string;
  total_amount: number;
  bill_items: Array<{ name?: string; quantity?: number; line_total?: number; item_type?: string }> | null;
}

export interface PeriodPayment {
  bill_id: string;
  payment_date: string;
  amount: number;
  payment_type: "payment" | "advance" | "refund";
  payment_mode: string;
}

export async function billsInPeriod(db: Db, from: string, to: string): Promise<PeriodBill[]> {
  const { data, error } = await db
    .from("bills")
    .select("id, bill_date, total_amount, bill_items")
    .eq("is_cancelled", false)
    .gte("bill_date", from)
    .lte("bill_date", to)
    .limit(10000);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as PeriodBill[];
}

export async function paymentsInPeriod(db: Db, from: string, to: string): Promise<PeriodPayment[]> {
  const { data, error } = await db
    .from("payments")
    .select("bill_id, payment_date, amount, payment_type, payment_mode")
    .gte("payment_date", from)
    .lte("payment_date", to)
    .limit(20000);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as PeriodPayment[];
}

export function signedAmount(p: Pick<PeriodPayment, "amount" | "payment_type">): number {
  return p.payment_type === "refund" ? -Number(p.amount) : Number(p.amount);
}

export function collectedTotal(payments: PeriodPayment[]): number {
  return r2(payments.reduce((s, p) => s + signedAmount(p), 0));
}

export function collectedByDay(payments: PeriodPayment[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of payments) out[p.payment_date] = r2((out[p.payment_date] ?? 0) + signedAmount(p));
  return out;
}

export function collectedByMode(payments: PeriodPayment[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of payments) out[p.payment_mode] = r2((out[p.payment_mode] ?? 0) + signedAmount(p));
  return out;
}

export interface OpenDue {
  billId: string;
  billNumber: string;
  billDate: string;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  patient: { id: string; full_name: string; uhid: string; phone: string } | null;
}

/** Every non-cancelled bill with money still owed, largest first. */
export async function openDues(db: Db): Promise<OpenDue[]> {
  const { data: bills, error } = await db
    .from("bills")
    .select("id, bill_number, bill_date, total_amount, patients(id, full_name, uhid, phone)")
    .eq("is_cancelled", false)
    .in("payment_status", ["due", "partial"])
    .order("bill_date", { ascending: true })
    .limit(5000);
  if (error) throw new Error(error.message);

  const list = (bills ?? []) as unknown as Array<{
    id: string; bill_number: string; bill_date: string; total_amount: number;
    patients: OpenDue["patient"];
  }>;
  if (list.length === 0) return [];

  const paidByBill = new Map<string, Array<{ amount: number; payment_type: string }>>();
  // Chunk to keep the IN list within URL limits.
  for (let i = 0; i < list.length; i += 200) {
    const ids = list.slice(i, i + 200).map((b) => b.id);
    const { data: pays, error: pErr } = await db.from("payments").select("bill_id, amount, payment_type").in("bill_id", ids);
    if (pErr) throw new Error(pErr.message);
    for (const p of (pays ?? []) as Array<{ bill_id: string; amount: number; payment_type: string }>) {
      const arr = paidByBill.get(p.bill_id) ?? [];
      arr.push(p);
      paidByBill.set(p.bill_id, arr);
    }
  }

  return list
    .map((b) => {
      const paid = amountPaid(paidByBill.get(b.id) ?? []);
      return {
        billId: b.id,
        billNumber: b.bill_number,
        billDate: b.bill_date,
        totalAmount: Number(b.total_amount),
        paidAmount: paid,
        dueAmount: r2(Number(b.total_amount) - paid),
        patient: b.patients,
      };
    })
    .filter((d) => d.dueAmount > 0.004)
    .sort((a, b) => b.dueAmount - a.dueAmount);
}

/** Top billed items in a set of bills, by revenue. */
export function topItems(bills: PeriodBill[], limit = 5) {
  const agg: Record<string, { count: number; revenue: number }> = {};
  for (const b of bills) {
    for (const item of b.bill_items ?? []) {
      const name = item.name ?? "Unknown";
      agg[name] ??= { count: 0, revenue: 0 };
      agg[name].count += Number(item.quantity ?? 1);
      agg[name].revenue = r2(agg[name].revenue + Number(item.line_total ?? 0));
    }
  }
  return Object.entries(agg)
    .sort((a, b) => b[1].revenue - a[1].revenue)
    .slice(0, limit)
    .map(([name, v]) => ({ name, ...v }));
}
