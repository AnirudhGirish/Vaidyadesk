import { describe, expect, it } from "vitest";
import { addDays, dateRange, financialYear, isoDateInTz } from "./dates";

describe("dates", () => {
  it("uses the clinic timezone, not UTC", () => {
    // 20:00 UTC on 31 Mar is already 1 Apr in India.
    const d = new Date("2026-03-31T20:00:00Z");
    expect(isoDateInTz(d, "UTC")).toBe("2026-03-31");
    expect(isoDateInTz(d, "Asia/Kolkata")).toBe("2026-04-01");
  });
  it("adds days across month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("builds inclusive ranges", () => {
    expect(dateRange("2026-01-30", "2026-02-02")).toEqual(["2026-01-30", "2026-01-31", "2026-02-01", "2026-02-02"]);
  });
  it("labels financial years", () => {
    expect(financialYear("2026-03-31")).toBe("25-26");
    expect(financialYear("2026-04-01")).toBe("26-27");
    expect(financialYear("2026-06-01", 1)).toBe("2026");
  });
});

import { startOfDayUtc } from "./dates";
describe("startOfDayUtc", () => {
  it("returns the UTC instant of local midnight", () => {
    expect(startOfDayUtc("2026-04-01", "Asia/Kolkata")).toBe("2026-03-31T18:30:00.000Z");
    expect(startOfDayUtc("2026-04-01", "UTC")).toBe("2026-04-01T00:00:00.000Z");
    expect(startOfDayUtc("2026-07-01", "America/New_York")).toBe("2026-07-01T04:00:00.000Z");
  });
});
