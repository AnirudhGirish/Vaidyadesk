import { describe, expect, it } from "vitest";
import { normalizePlan } from "./insights";

describe("normalizePlan", () => {
  const today = "2026-12-16";
  it("defaults to the last 30 days", () => {
    expect(normalizePlan({ tool: "revenue" }, today)).toMatchObject({ from_date: "2026-11-17", to_date: today, limit: 10 });
  });
  it("never looks into the future and swaps reversed ranges", () => {
    const p = normalizePlan({ tool: "visits", from_date: "2026-12-31", to_date: "2026-12-01" }, today);
    expect(p.to_date).toBe(today);
    expect(p.from_date).toBe("2026-12-01");
  });
  it("caps the period at two years and clamps limit", () => {
    const p = normalizePlan({ tool: "top_items", from_date: "2010-01-01", limit: 500 }, today);
    expect(p.from_date >= "2024-12-15").toBe(true);
    expect(p.limit).toBe(20);
  });
  it("rejects garbage dates", () => {
    const p = normalizePlan({ tool: "revenue", from_date: "last month; drop table", to_date: "x" }, today);
    expect(p.to_date).toBe(today);
    expect(p.from_date).toBe("2026-11-17");
  });
});
