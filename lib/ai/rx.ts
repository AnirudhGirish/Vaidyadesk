/**
 * Prescription → bill helpers that need no AI.
 */

export function normalizeName(s: string): string {
  return s
    .toLowerCase()
    .replace(/\b(tab|tabs|tablet|tablets|cap|caps|capsule|capsules|syp|syrup|churna|choornam|kashayam|kwath|arishta|asava|oil|taila|tailam|ghrita|vati|gutika|bhasma|lehyam|avaleha)\b\.?/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Exact match on the normalised name, else a unique containment match. */
export function matchByName<T extends { id: string; name: string }>(name: string, catalogue: T[]): T | null {
  const n = normalizeName(name);
  if (!n) return null;
  const exact = catalogue.filter((c) => normalizeName(c.name) === n);
  if (exact.length === 1) return exact[0];
  const contains = catalogue.filter((c) => {
    const cn = normalizeName(c.name);
    return cn.length >= 4 && n.length >= 4 && (cn.includes(n) || n.includes(cn));
  });
  return contains.length === 1 ? contains[0] : null;
}

const PER_DAY: Record<string, number> = {
  od: 1, qd: 1, hs: 1, bd: 2, bid: 2, tds: 3, tid: 3, qid: 4, qds: 4,
};

/**
 * Units to dispense from dosage × frequency × duration when all three are
 * clearly stated ("2 tabs", "BD" / "1-0-1", "15 days"). Otherwise null.
 */
export function suggestQuantity(dosage?: string | null, frequency?: string | null, duration?: string | null): number | null {
  const perDose = Number((dosage ?? "").match(/(\d+(?:\.\d+)?)/)?.[1] ?? NaN);
  const f = (frequency ?? "").toLowerCase().trim();
  let perDay: number | null = null;
  const pattern = f.match(/^(\d)\s*-\s*(\d)\s*-\s*(\d)(?:\s*-\s*(\d))?$/);
  if (pattern) perDay = pattern.slice(1).filter(Boolean).reduce((s, x) => s + Number(x), 0);
  else {
    const key = Object.keys(PER_DAY).find((k) => new RegExp(`\\b${k}\\b`).test(f));
    if (key) perDay = PER_DAY[key];
    else {
      const times = f.match(/(\d+)\s*(?:times|x)\s*(?:a|per)?\s*day/);
      if (times) perDay = Number(times[1]);
      else if (/once\s+(?:a\s+)?daily|once a day/.test(f)) perDay = 1;
      else if (/twice/.test(f)) perDay = 2;
      else if (/thrice/.test(f)) perDay = 3;
    }
  }
  const d = (duration ?? "").toLowerCase();
  const num = Number(d.match(/(\d+)/)?.[1] ?? NaN);
  const days = /week/.test(d) ? num * 7 : /month/.test(d) ? num * 30 : /day/.test(d) || /^\d+$/.test(d.trim()) ? num : NaN;

  if (!Number.isFinite(perDose) || !perDay || !Number.isFinite(days) || perDose <= 0 || days <= 0) return null;
  const q = Math.ceil(perDose * perDay * days);
  return q > 0 && q <= 1000 ? q : null;
}
