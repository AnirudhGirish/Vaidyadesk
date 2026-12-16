import { z } from "zod";

const hex = z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Use a hex colour like #1A3D2B");
const prefix = z.string().regex(/^[A-Za-z0-9]{1,10}$/, "Letters and digits only, up to 10");
const optionalText = (max: number) => z.string().trim().max(max).optional();

export const updateSettingsSchema = z
  .object({
    clinic_name: z.string().trim().min(1).max(120).optional(),
    tagline: optionalText(160),
    address: optionalText(500),
    phone: optionalText(40),
    email: z.string().trim().email().optional().or(z.literal("")),
    gst_number: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^$|^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, "Enter a valid 15-character GSTIN")
      .optional(),
    logo_url: z.string().trim().url().max(500).optional().or(z.literal("")),
    default_gst_rate: z.number().min(0).max(28).optional(),
    max_frontdesk_discount: z.number().min(0).max(100).optional(),
    bill_prefix: prefix.optional(),
    uhid_prefix: prefix.optional(),
    financial_year_start_month: z.number().int().min(1).max(12).optional(),
    doctor_qualification: optionalText(200),
    doctor_registration: optionalText(100),
    brand_primary_color: hex.optional(),
    brand_accent_color: hex.optional(),
    timezone: z
      .string()
      .refine((tz) => {
        try {
          new Intl.DateTimeFormat("en", { timeZone: tz });
          return true;
        } catch {
          return false;
        }
      }, "Unknown timezone")
      .optional(),
    ai_enabled: z.boolean().optional(),
    invoice_footer: optionalText(500),
    practice_type: z.enum(["general", "ayurveda", "dental"]).optional(),
  })
  .strict();

export const signatureUploadSchema = z.object({
  signature_data: z.string().min(1),
  file_name: z.string().optional(),
});

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
