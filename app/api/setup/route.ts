import { NextRequest } from "next/server";
import { z } from "zod";
import { createServiceClient } from "@/lib/supabase/server";
import { successResponse, errorResponse, ErrorCodes } from "@/lib/utils/response";
import { getSetupStatus, checkSetupToken } from "@/lib/setup/status";
import { passwordSchema, upsertPasswordAccount, findUserIdByEmail } from "@/lib/auth/accounts";
import { invalidateClinicSettings } from "@/lib/clinic/settings";
import { updateSettingsSchema } from "@/lib/validations/settings";

const SetupSchema = z.object({
  token: z.string().optional(),
  owner: z.object({
    full_name: z.string().trim().min(2, "Enter your name").max(100),
    email: z.string().trim().toLowerCase().email("Enter a valid email"),
    // Omitted when the owner will sign in with Google.
    password: passwordSchema.optional(),
  }),
  clinic: z.object({
    clinic_name: z.string().trim().min(2, "Enter the clinic name").max(120),
    practice_type: z.enum(["general", "ayurveda", "dental"]),
    phone: z.string().trim().max(40).optional(),
    address: z.string().trim().max(500).optional(),
    email: z.string().trim().email().optional().or(z.literal("")),
    gst_number: z.string().optional(),
    timezone: z.string().optional(),
    brand_primary_color: z.string().optional(),
    doctor_qualification: z.string().trim().max(200).optional(),
    doctor_registration: z.string().trim().max(100).optional(),
  }),
  starter_catalogue: z.boolean().default(true),
});

const STARTER: Record<"general" | "ayurveda" | "dental", Array<{ name: string; category: string; base_price: number }>> = {
  general: [
    { name: "Consultation", category: "Consultation", base_price: 500 },
    { name: "Follow-up consultation", category: "Consultation", base_price: 300 },
    { name: "Dressing", category: "Procedure", base_price: 200 },
    { name: "Injection administration", category: "Procedure", base_price: 100 },
  ],
  dental: [
    { name: "Dental consultation", category: "Consultation", base_price: 300 },
    { name: "Scaling & polishing", category: "Preventive", base_price: 1200 },
    { name: "Tooth-coloured filling", category: "Restorative", base_price: 1500 },
    { name: "Root canal treatment", category: "Endodontics", base_price: 5000 },
    { name: "Extraction", category: "Oral surgery", base_price: 800 },
    { name: "Dental X-ray (IOPA)", category: "Diagnostics", base_price: 200 },
  ],
  ayurveda: [
    { name: "Consultation", category: "Consultation", base_price: 500 },
    { name: "Follow-up consultation", category: "Consultation", base_price: 300 },
    { name: "Abhyanga", category: "Therapy", base_price: 1500 },
    { name: "Shirodhara", category: "Therapy", base_price: 2000 },
  ],
};

/**
 * POST /api/setup — one-time clinic setup: owner account, clinic details,
 * optional starter catalogue. Refused once setup is complete. In production
 * it requires SETUP_TOKEN so nobody else can claim a fresh deployment.
 */
export async function POST(request: NextRequest) {
  const status = await getSetupStatus();
  if (status.stage === "done") {
    return errorResponse(ErrorCodes.CONFLICT, "This clinic is already set up. Sign in instead.", 409);
  }
  if (status.stage !== "setup") {
    return errorResponse(ErrorCodes.CONFLICT, "Finish connecting the database first.", 409);
  }

  const parsed = SetupSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return errorResponse(ErrorCodes.VALIDATION_ERROR, first?.message ?? "Check the form", 422, parsed.error.flatten());
  }
  const { token, owner, clinic, starter_catalogue } = parsed.data;
  if (!checkSetupToken(token)) {
    return errorResponse(ErrorCodes.FORBIDDEN, "The setup code is missing or wrong. It is the SETUP_TOKEN value in your environment.", 403);
  }

  // Reuse the settings rules (GSTIN, colours, timezone) for the clinic fields.
  const { practice_type, ...rest } = clinic;
  const settings = updateSettingsSchema.safeParse(
    Object.fromEntries(Object.entries({ ...rest, practice_type }).filter(([, v]) => v !== undefined && v !== "")),
  );
  if (!settings.success) {
    const first = settings.error.issues[0];
    return errorResponse(ErrorCodes.VALIDATION_ERROR, first ? `${first.path.join(".")}: ${first.message}` : "Check the clinic details", 422);
  }

  const db = createServiceClient();
  const { data: row, error: rowError } = await db.from("clinic_settings").select("id").limit(1).single();
  if (rowError || !row) return errorResponse(ErrorCodes.INTERNAL_ERROR, "Clinic settings row is missing. Re-run the database setup.", 500);
  const settingsId = (row as { id: string }).id;

  // Name the owner first: the sign-up trigger makes that email the doctor.
  const { error: ownerError } = await db
    .from("clinic_settings")
    .update({ ...settings.data, owner_email: owner.email } as never)
    .eq("id", settingsId);
  if (ownerError) return errorResponse(ErrorCodes.INTERNAL_ERROR, ownerError.message, 500);

  let ownerId: string | null = null;
  try {
    if (owner.password) {
      ownerId = (await upsertPasswordAccount(db, { email: owner.email, password: owner.password, fullName: owner.full_name })).userId;
    } else {
      ownerId = await findUserIdByEmail(db, owner.email); // signed in with Google before setup
    }
  } catch (e) {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, e instanceof Error ? e.message : "Could not create the account", 422);
  }

  // Whatever existed before, this account is the active doctor.
  if (ownerId) {
    await db
      .from("profiles")
      .update({ role: "doctor", is_active: true, full_name: owner.full_name, approved_at: new Date().toISOString() } as never)
      .eq("id", ownerId);
  }

  if (starter_catalogue) {
    const { count } = await db.from("catalogue_services").select("id", { count: "exact", head: true });
    if (!count) {
      await db.from("catalogue_services").insert(
        STARTER[practice_type].map((s) => ({ ...s, duration_type: "single", gst_applicable: false, gst_rate: 18 })) as never,
      );
    }
  }

  await db.from("clinic_settings").update({ setup_completed_at: new Date().toISOString() } as never).eq("id", settingsId);
  invalidateClinicSettings();

  return successResponse({ email: owner.email, method: owner.password ? "password" : "google" }, undefined, 201);
}
