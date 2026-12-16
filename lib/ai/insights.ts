/**
 * "Ask your data": a fixed catalogue of read-only report queries.
 *
 * The model never writes SQL and never sees patient records. It only picks one
 * of these named queries with parameters; the server validates the parameters,
 * runs the query and returns aggregates (counts and amounts).
 */
import type { createServiceClient } from "@/lib/supabase/server";
import { addDays, isIsoDate, startOfDayUtc } from "@/lib/utils/dates";
import {
  billsInPeriod, collectedByMode, collectedTotal, openDues, paymentsInPeriod, signedAmount, topItems,
} from "@/lib/reports/finance";

type Db = ReturnType<typeof createServiceClient>;

export const INSIGHT_TOOLS = {
  revenue: "Money collected (net of refunds) and amount billed in a period, optionally grouped by day, week or month.",
  payment_modes: "Money collected in a period split by payment mode (cash, upi, card, ...).",
  top_items: "Best-selling services or medicines in a period by revenue and quantity.",
  patients: "New patient registrations in a period, optionally grouped by day, week or month; split by new/returning type.",
  visits: "Number of visits in a period by status, optionally grouped by day, week or month.",
  dues: "Outstanding balances right now: total owed, number of bills, and the age of the oldest dues (no names).",
  treatments: "Treatment courses started in a period: count, completion rate, sessions delivered, most common therapies.",
  low_stock: "Items at or below their low-stock threshold right now.",
} as const;

export type InsightTool = keyof typeof INSIGHT_TOOLS;

export interface InsightPlan {
  tool: InsightTool | "unsupported";
  from_date?: string;
  to_date?: string;
  group_by?: "day" | "week" | "month" | "none";
  item_type?: "service" | "medicine" | "any";
  limit?: number;
  reason?: string;
}

export interface InsightResult {
  tool: InsightTool;
  period?: { from: string; to: string };
  rows: Array<Record<string, string | number>>;
  totals?: Record<string, number>;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

function bucket(date: string, g: InsightPlan["group_by"]): string {
  if (g === "month") return date.slice(0, 7);
  if (g === "week") {
    const d = new Date(`${date}T00:00:00Z`);
    const dow = (d.getUTCDay() + 6) % 7; // Monday = 0
    return addDays(date, -dow);
  }
  if (g === "day") return date;
  return "total";
}

/** Clamp the period to valid dates, at most 2 years, ending no later than today. */
export function normalizePlan(plan: InsightPlan, today: string): InsightPlan & { from_date: string; to_date: string } {
  let to = isIsoDate(plan.to_date) ? plan.to_date : today;
  let from = isIsoDate(plan.from_date) ? plan.from_date : addDays(to > today ? today : to, -29);
  if (from > to) [from, to] = [to, from];
  if (to > today) to = today;
  if (from > to) from = to;
  if (addDays(from, 731) < to) from = addDays(to, -731);
  const limit = Math.min(20, Math.max(1, Math.round(Number(plan.limit) || 10)));
  return { ...plan, from_date: from, to_date: to, limit };
}

export async function runInsight(db: Db, raw: InsightPlan, today: string, tz: string): Promise<InsightResult> {
  const p = normalizePlan(raw, today);
  const period = { from: p.from_date, to: p.to_date };
  const g = p.group_by ?? "none";

  switch (p.tool) {
    case "revenue": {
      const [bills, payments] = await Promise.all([billsInPeriod(db, period.from, period.to), paymentsInPeriod(db, period.from, period.to)]);
      const rows: Record<string, { period: string; collected: number; billed: number; bills: number }> = {};
      const row = (k: string) => (rows[k] ??= { period: k, collected: 0, billed: 0, bills: 0 });
      for (const b of bills) { const r = row(bucket(b.bill_date, g)); r.billed = r2(r.billed + Number(b.total_amount)); r.bills++; }
      for (const pay of payments) { const r = row(bucket(pay.payment_date, g)); r.collected = r2(r.collected + signedAmount(pay)); }
      return {
        tool: "revenue", period,
        rows: Object.values(rows).sort((a, b) => a.period.localeCompare(b.period)),
        totals: { collected: collectedTotal(payments), billed: r2(bills.reduce((s, b) => s + Number(b.total_amount), 0)), bills: bills.length },
      };
    }
    case "payment_modes": {
      const payments = await paymentsInPeriod(db, period.from, period.to);
      const modes = collectedByMode(payments);
      return { tool: "payment_modes", period, rows: Object.entries(modes).map(([mode, amount]) => ({ mode, amount })), totals: { collected: collectedTotal(payments) } };
    }
    case "top_items": {
      const bills = await billsInPeriod(db, period.from, period.to);
      const filtered = p.item_type && p.item_type !== "any"
        ? bills.map((b) => ({ ...b, bill_items: (b.bill_items ?? []).filter((i) => i.item_type === p.item_type) }))
        : bills;
      return { tool: "top_items", period, rows: topItems(filtered, p.limit) };
    }
    case "patients": {
      const { data, error } = await db.from("patients").select("created_at, patient_type")
        .gte("created_at", startOfDayUtc(period.from, tz)).lt("created_at", startOfDayUtc(addDays(period.to, 1), tz)).limit(20000);
      if (error) throw new Error(error.message);
      const rows: Record<string, { period: string; registrations: number }> = {};
      const types: Record<string, number> = {};
      for (const pt of (data ?? []) as Array<{ created_at: string; patient_type: string }>) {
        const day = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(pt.created_at));
        const k = bucket(day, g);
        (rows[k] ??= { period: k, registrations: 0 }).registrations++;
        types[pt.patient_type] = (types[pt.patient_type] ?? 0) + 1;
      }
      return { tool: "patients", period, rows: Object.values(rows).sort((a, b) => a.period.localeCompare(b.period)), totals: { total: (data ?? []).length, ...types } };
    }
    case "visits": {
      const { data, error } = await db.from("visits").select("visit_date, status").gte("visit_date", period.from).lte("visit_date", period.to).limit(50000);
      if (error) throw new Error(error.message);
      const rows: Record<string, Record<string, string | number>> = {};
      const totals: Record<string, number> = {};
      for (const v of (data ?? []) as Array<{ visit_date: string; status: string }>) {
        const k = bucket(v.visit_date, g);
        const r = (rows[k] ??= { period: k, total: 0 });
        r.total = Number(r.total) + 1;
        r[v.status] = Number(r[v.status] ?? 0) + 1;
        totals[v.status] = (totals[v.status] ?? 0) + 1;
      }
      return { tool: "visits", period, rows: Object.values(rows).sort((a, b) => String(a.period).localeCompare(String(b.period))), totals };
    }
    case "dues": {
      const dues = await openDues(db);
      const ages = dues.map((d) => Math.round((Date.parse(today) - Date.parse(d.billDate)) / 86_400_000));
      const bands = { "0-30 days": 0, "31-90 days": 0, "over 90 days": 0 };
      const amounts = { "0-30 days": 0, "31-90 days": 0, "over 90 days": 0 };
      dues.forEach((d, i) => {
        const k = ages[i] <= 30 ? "0-30 days" : ages[i] <= 90 ? "31-90 days" : "over 90 days";
        bands[k]++;
        amounts[k] = r2(amounts[k] + d.dueAmount);
      });
      return {
        tool: "dues",
        rows: (Object.keys(bands) as Array<keyof typeof bands>).map((k) => ({ age: k, bills: bands[k], amount: amounts[k] })),
        totals: { amount_owed: r2(dues.reduce((s, d) => s + d.dueAmount, 0)), bills: dues.length, oldest_days: ages.length ? Math.max(...ages) : 0 },
      };
    }
    case "treatments": {
      const { data, error } = await db.from("patient_treatments").select("service_name, status, sessions_total, sessions_consumed")
        .gte("start_date", period.from).lte("start_date", period.to).limit(20000);
      if (error) throw new Error(error.message);
      const list = (data ?? []) as Array<{ service_name: string; status: string; sessions_total: number; sessions_consumed: number }>;
      const by: Record<string, { therapy: string; courses: number; completed: number; sessions: number }> = {};
      for (const t of list) {
        const r = (by[t.service_name] ??= { therapy: t.service_name, courses: 0, completed: 0, sessions: 0 });
        r.courses++; r.sessions += t.sessions_consumed; if (t.status === "completed") r.completed++;
      }
      const completed = list.filter((t) => t.status === "completed").length;
      return {
        tool: "treatments", period,
        rows: Object.values(by).sort((a, b) => b.courses - a.courses).slice(0, p.limit),
        totals: { courses: list.length, completed, completion_rate_pct: list.length ? Math.round((completed / list.length) * 100) : 0, sessions: list.reduce((s, t) => s + t.sessions_consumed, 0) },
      };
    }
    case "low_stock": {
      const [svc, med] = await Promise.all([
        db.from("catalogue_services").select("name, current_stock, low_stock_threshold, unit").eq("track_stock", true).eq("is_active", true),
        db.from("catalogue_medicines").select("name, current_stock, low_stock_threshold, unit").eq("track_stock", true).eq("is_active", true),
      ]);
      const all = [...((svc.data ?? []) as Array<Record<string, unknown>>), ...((med.data ?? []) as Array<Record<string, unknown>>)];
      const low = all
        .filter((i) => Number(i.current_stock ?? 0) <= Number(i.low_stock_threshold ?? 0))
        .map((i) => ({ item: String(i.name), in_stock: Number(i.current_stock ?? 0), threshold: Number(i.low_stock_threshold ?? 0) }))
        .sort((a, b) => a.in_stock - b.in_stock);
      return { tool: "low_stock", rows: low, totals: { items: low.length } };
    }
    default:
      throw new Error("Unsupported query");
  }
}
