/**
 * Clinic settings (server-side only).
 *
 * Every deployment serves exactly one clinic; its identity, branding and
 * operational rules live in the single `clinic_settings` row. Read it through
 * here so pages, API routes and prints share one cached copy.
 */
import { cache } from "react";
import { createServiceClient } from "@/lib/supabase/server";
import { DEFAULT_TIMEZONE, todayInTz } from "@/lib/utils/dates";
import type { ClinicSettings, PracticeType } from "@/types/database";

export const DEFAULT_SETTINGS: ClinicSettings = {
  id: "",
  clinic_name: "My Clinic",
  tagline: null,
  address: null,
  phone: null,
  email: null,
  gst_number: null,
  logo_url: null,
  default_gst_rate: 18,
  max_frontdesk_discount: 10,
  bill_prefix: "INV",
  uhid_prefix: "PT",
  financial_year_start_month: 4,
  doctor_qualification: "",
  doctor_registration: "",
  brand_primary_color: "#1A3D2B",
  brand_accent_color: "#B8922A",
  timezone: DEFAULT_TIMEZONE,
  owner_email: null,
  ai_enabled: false,
  invoice_footer: null,
  practice_type: "general",
  setup_completed_at: null,
  updated_at: "",
  updated_by: null,
};

const TTL_MS = 30_000;
let memo: { at: number; value: ClinicSettings } | null = null;

async function load(): Promise<ClinicSettings> {
  if (memo && Date.now() - memo.at < TTL_MS) return memo.value;
  let data: unknown = null;
  try {
    const db = createServiceClient();
    const res = await db.from("clinic_settings").select("*").limit(1).maybeSingle();
    if (res.error) throw new Error(res.error.message);
    data = res.data;
  } catch (e) {
    // Never take the whole app down (or fail a build) over branding.
    console.error("Failed to load clinic settings:", e instanceof Error ? e.message : e);
    return memo?.value ?? DEFAULT_SETTINGS;
  }
  const value = { ...DEFAULT_SETTINGS, ...((data as unknown as Partial<ClinicSettings> | null) ?? {}) } as ClinicSettings;
  memo = { at: Date.now(), value };
  return value;
}

/** Cached per request (React cache) and across requests for a short TTL. */
export const getClinicSettings = cache(load);

/** Call after the settings row is updated so the next read is fresh. */
export function invalidateClinicSettings() {
  memo = null;
}

/** Today's date (YYYY-MM-DD) in the clinic's timezone. */
export async function clinicToday(): Promise<string> {
  const s = await getClinicSettings();
  return todayInTz(s.timezone || DEFAULT_TIMEZONE);
}

/** Public, non-sensitive branding safe to send to any browser (incl. login page). */
export interface PublicBranding {
  clinic_name: string;
  tagline: string | null;
  logo_url: string | null;
  brand_primary_color: string;
  brand_accent_color: string;
  practice_type: PracticeType;
}

export async function getPublicBranding(): Promise<PublicBranding> {
  const s = await getClinicSettings();
  return {
    clinic_name: s.clinic_name,
    tagline: s.tagline,
    logo_url: s.logo_url,
    brand_primary_color: s.brand_primary_color,
    brand_accent_color: s.brand_accent_color,
    practice_type: (["ayurveda", "dental"] as const).find((t) => t === s.practice_type) ?? "general",
  };
}
