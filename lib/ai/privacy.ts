/**
 * Removes direct identifiers from text before it is sent to the AI provider.
 *
 * Clinical content is needed for the features to work; identifiers are not.
 * Structured prompts are built without names, phones, emails or IDs, and any
 * free text typed by staff passes through `redact` as a second line of defence.
 */

const PATTERNS: Array<[RegExp, string]> = [
  [/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]"],
  // Indian mobile numbers, with or without +91 / 0 and spaces or dashes.
  [/(?:\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}\b/g, "[phone]"],
  // Aadhaar-style 12-digit numbers (optionally grouped 4-4-4).
  [/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, "[id-number]"],
  // Patient IDs such as PT-2026-00001.
  [/\b[A-Za-z0-9]{1,10}-\d{4}-\d{3,}\b/g, "[patient-id]"],
];

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function redact(text: string | null | undefined, names: Array<string | null | undefined> = []): string {
  if (!text) return "";
  let out = text;
  for (const [re, repl] of PATTERNS) out = out.replace(re, repl);

  // Replace the patient's own name (full and each part of 3+ letters).
  const parts = new Set<string>();
  for (const n of names) {
    if (!n) continue;
    const full = n.trim();
    if (full.length >= 3) parts.add(full);
    for (const p of full.split(/\s+/)) if (p.replace(/\./g, "").length >= 3) parts.add(p);
  }
  const sorted = [...parts].sort((a, b) => b.length - a.length);
  for (const p of sorted) out = out.replace(new RegExp(`\\b${escapeRegExp(p)}\\b`, "gi"), "the patient");
  return out;
}

/** Age in whole years from an ISO date of birth (never the date itself). */
export function ageFromDob(dob: string | null | undefined, today = new Date()): number | null {
  if (!dob) return null;
  const b = new Date(dob);
  if (Number.isNaN(b.getTime())) return null;
  let age = today.getFullYear() - b.getFullYear();
  const m = today.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < b.getDate())) age--;
  return age;
}
