import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/middleware/auth";
import { requireRole } from "@/lib/middleware/role";
import { createServiceClient } from "@/lib/supabase/server";
import { successResponse, errorResponse, ErrorCodes } from "@/lib/utils/response";
import { dbErrorResponse } from "@/lib/utils/rpc";
import { createAuditLog } from "@/lib/utils/audit";
import { updateSettingsSchema } from "@/lib/validations/settings";
import { getClinicSettings, invalidateClinicSettings } from "@/lib/clinic/settings";

/** GET /api/settings — clinic settings for signed-in staff. */
export async function GET() {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const settings = await getClinicSettings();
  // owner_email is only relevant to the doctor managing access.
  if (auth.profile.role !== "doctor") {
    const { owner_email: _owner, ...rest } = settings;
    void _owner;
    return successResponse(rest);
  }
  return successResponse(settings);
}

/** PUT /api/settings — doctor only. */
export async function PUT(request: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;
  const forbidden = requireRole(auth, "doctor");
  if (forbidden) return forbidden;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, "Invalid JSON body", 400);
  }

  const result = updateSettingsSchema.safeParse(body);
  if (!result.success) {
    const first = result.error.issues[0];
    return errorResponse(
      ErrorCodes.VALIDATION_ERROR,
      first ? `${first.path.join(".")}: ${first.message}` : "Validation failed",
      422,
      result.error.flatten(),
    );
  }

  const db = createServiceClient();
  const { data: current, error: fetchError } = await db.from("clinic_settings").select("*").limit(1).single();
  if (fetchError || !current) return errorResponse(ErrorCodes.NOT_FOUND, "Clinic settings not found", 404);
  const before = current as Record<string, unknown>;

  const { data: settings, error } = await db
    .from("clinic_settings")
    .update({ ...result.data, updated_by: auth.userId } as never)
    .eq("id", before.id as string)
    .select()
    .single();
  if (error || !settings) return dbErrorResponse(error, "Failed to update settings");

  invalidateClinicSettings();
  await createAuditLog(auth, "clinic_settings", before.id as string, "update", before, settings as Record<string, unknown>);
  return successResponse(settings);
}
