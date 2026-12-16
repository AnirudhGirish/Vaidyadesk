import { NextRequest } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/middleware/auth";
import { requireRole } from "@/lib/middleware/role";
import { createServiceClient } from "@/lib/supabase/server";
import { successResponse, errorResponse, ErrorCodes } from "@/lib/utils/response";
import { dbErrorResponse } from "@/lib/utils/rpc";
import { createAuditLog } from "@/lib/utils/audit";
import type { Profile } from "@/types/database";
import { passwordSchema } from "@/lib/auth/accounts";

interface RouteParams {
  params: Promise<{ id: string }>;
}

const UpdateStaffSchema = z
  .object({
    role: z.enum(["doctor", "frontdesk"]).optional(),
    is_active: z.boolean().optional(),
    full_name: z.string().trim().min(1).max(100).optional(),
    // Set a new password for the person (e.g. they forgot it). Never stored or logged here.
    password: passwordSchema.optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "Nothing to update");

/**
 * PUT /api/staff/[id] — approve/deactivate a staff member or change their role.
 * Doctor only. The clinic must always keep at least one active doctor, and a
 * doctor cannot demote or deactivate themselves.
 */
export async function PUT(request: NextRequest, { params }: RouteParams) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;
  const forbidden = requireRole(auth, "doctor");
  if (forbidden) return forbidden;

  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, "Invalid ID format", 400);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, "Invalid JSON", 400);
  }
  const parsed = UpdateStaffSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, parsed.error.issues[0]?.message ?? "Validation failed", 422);
  }
  const change = parsed.data;

  const db = createServiceClient();
  const { data: target } = await db.from("profiles").select("*").eq("id", id).maybeSingle();
  if (!target) return errorResponse(ErrorCodes.NOT_FOUND, "Staff member not found", 404);
  const before = target as Profile;

  const losesDoctor =
    before.role === "doctor" && before.is_active && (change.role === "frontdesk" || change.is_active === false);

  if (losesDoctor && id === auth.userId) {
    return errorResponse(ErrorCodes.CONFLICT, "You cannot remove your own doctor access. Ask another doctor.", 409);
  }
  if (losesDoctor) {
    const { count } = await db
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "doctor")
      .eq("is_active", true);
    if ((count ?? 0) <= 1) {
      return errorResponse(ErrorCodes.CONFLICT, "The clinic must keep at least one active doctor", 409);
    }
  }

  const { password, ...profileChange } = change;
  if (password) {
    const { error: pwError } = await db.auth.admin.updateUserById(id, { password, email_confirm: true });
    if (pwError) return errorResponse(ErrorCodes.VALIDATION_ERROR, pwError.message, 422);
    await createAuditLog(auth, "profiles", id, "update", null, { password_reset_by: auth.userId });
    if (Object.keys(profileChange).length === 0) return successResponse({ id, password_reset: true });
  }

  const update: Record<string, unknown> = { ...profileChange };
  if (change.is_active === true && !before.is_active) {
    update.approved_by = auth.userId;
    update.approved_at = new Date().toISOString();
  }

  const { data, error } = await db.from("profiles").update(update as never).eq("id", id).select().single();
  if (error || !data) return dbErrorResponse(error, "Failed to update staff member");

  await createAuditLog(
    auth, "profiles", id, "update",
    { role: before.role, is_active: before.is_active, full_name: before.full_name },
    { role: (data as Profile).role, is_active: (data as Profile).is_active, full_name: (data as Profile).full_name },
  );
  return successResponse(data);
}
