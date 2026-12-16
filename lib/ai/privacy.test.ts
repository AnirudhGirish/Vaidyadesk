import { describe, expect, it } from "vitest";
import { ageFromDob, redact } from "./privacy";

describe("redact", () => {
  it("removes phones, emails, patient IDs and Aadhaar-style numbers", () => {
    const out = redact("Call 9876543210 or +91 98765-43210, mail a.b@x.in, ID PT-2026-00042, UID 1234 5678 9012");
    expect(out).not.toMatch(/9876543210|98765-43210|a\.b@x\.in|PT-2026-00042|1234 5678 9012/);
    expect(out).toContain("[phone]");
    expect(out).toContain("[email]");
    expect(out).toContain("[patient-id]");
    expect(out).toContain("[id-number]");
  });

  it("replaces the patient's name, whole and in parts, case-insensitively", () => {
    const out = redact("Ramesh Kumar reports pain. ramesh says it began last week. Kumar's wife agrees.", ["Ramesh Kumar"]);
    expect(out).not.toMatch(/ramesh|kumar/i);
    expect(out).toContain("the patient reports pain");
  });

  it("keeps clinical content and short words intact", () => {
    const out = redact("Vata aggravation, BP 130/85, 2 tabs BD x 15 days", ["Al Li"]);
    expect(out).toBe("Vata aggravation, BP 130/85, 2 tabs BD x 15 days");
  });
});

describe("ageFromDob", () => {
  it("computes whole years", () => {
    expect(ageFromDob("1990-06-15", new Date("2026-06-14"))).toBe(35);
    expect(ageFromDob("1990-06-15", new Date("2026-06-15"))).toBe(36);
    expect(ageFromDob(null)).toBeNull();
  });
});
