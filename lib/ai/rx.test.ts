import { describe, expect, it } from "vitest";
import { isPackUnit, matchByName, normalizeName, suggestQuantity } from "./rx";

const cat = [
  { id: "1", name: "Ashwagandha Churna" },
  { id: "2", name: "Triphala Tablets" },
  { id: "3", name: "Mahanarayan Taila" },
  { id: "4", name: "Dashamoola Kashayam" },
];

describe("rx name matching", () => {
  it("normalises dosage-form words", () => {
    expect(normalizeName("Tab. Triphala")).toBe("triphala");
  });
  it("matches exact and unique containment", () => {
    expect(matchByName("triphala tab", cat)?.id).toBe("2");
    expect(matchByName("Mahanarayan oil", cat)?.id).toBe("3");
    expect(matchByName("Dashamoola", cat)?.id).toBe("4");
  });
  it("returns null when unsure", () => {
    expect(matchByName("Brahmi", cat)).toBeNull();
    expect(matchByName("a", cat)).toBeNull();
  });
});

describe("suggestQuantity", () => {
  it("multiplies dose × frequency × duration", () => {
    expect(suggestQuantity("2 tabs", "BD", "15 days")).toBe(60);
    expect(suggestQuantity("1", "1-0-1", "2 weeks")).toBe(28);
    expect(suggestQuantity("1 cap", "3 times a day", "10 days")).toBe(30);
  });
  it("returns null when anything is unclear", () => {
    expect(suggestQuantity("5 ml", "as needed", "15 days")).toBeNull();
    expect(suggestQuantity(null, "BD", "15 days")).toBeNull();
    expect(suggestQuantity("1", "BD", "until better")).toBeNull();
  });
  it("does not multiply measured doses such as syrups and drops", () => {
    expect(suggestQuantity("10 ml", "TDS", "5 days")).toBeNull();
    expect(suggestQuantity("1 tsp", "BD", "7 days")).toBeNull();
    expect(suggestQuantity("2 drops", "QID", "5 days")).toBeNull();
    expect(suggestQuantity("1 tablet", "OD", "5 days")).toBe(5);
  });
});

describe("isPackUnit", () => {
  it("recognises pack units", () => {
    for (const u of ["strip", "Bottle", "tube", "box", "pack of 10"]) expect(isPackUnit(u)).toBe(true);
    for (const u of ["tablet", "capsule", "sachet", "session", null, ""]) expect(isPackUnit(u)).toBe(false);
  });
});
