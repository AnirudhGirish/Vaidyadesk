import { NextRequest } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/middleware/auth";
import { requireRole } from "@/lib/middleware/role";
import { createServiceClient } from "@/lib/supabase/server";
import { successResponse, errorResponse, ErrorCodes } from "@/lib/utils/response";
import { dbErrorResponse } from "@/lib/utils/rpc";
import { createAuditLog } from "@/lib/utils/audit";

const InviteSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  role: z.enum(["doctor", "frontdesk"]).default("frontdesk"),
});

/**
 * POST /api/staff/invites — pre-approve an email. When that person signs in
 * with Google for the first time they get the invited role immediately.
 * If they already signed in and are pending, they are approved now.
 */
export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;
  const forbidden = requireRole(auth, "doctor");
  if (forbidden) return forbidden;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, "Invalid JSON", 400);
  }
  const parsed = InviteSchema.safeParse(body);
  if (!parsed.success) return errorResponse(ErrorCodes.VALIDATION_ERROR, "Enter a valid email address", 422);
  const { email, role } = parsed.data;

  const db = createServiceClient();

  // Case-insensitive: accounts created before emails were normalised may be mixed case.
  const pattern = email.replace(/[\\%_]/g, (c) => `\\${c}`);
  const { data: existing } = await db.from("profiles").select("id, is_active").ilike("email", pattern).limit(1).maybeSingle();
  if (existing) {
    const p = existing as { id: string; is_active: boolean };
    if (p.is_active) return errorResponse(ErrorCodes.CONFLICT, "This person already has access", 409);
    const { error } = await db
      .from("profiles")
      .update({ is_active: true, role, approved_by: auth.userId, approved_at: new Date().toISOString() } as never)
      .eq("id", p.id);
    if (error) return dbErrorResponse(error, "Failed to approve staff member");
    await createAuditLog(auth, "profiles", p.id, "update", { is_active: false }, { is_active: true, role });
    return successResponse({ email, role, approved: true }, undefined, 201);
  }

  const { error } = await db
    .from("staff_invites")
    .upsert({ email, role, invited_by: auth.userId, accepted_at: null } as never, { onConflict: "email" });
  if (error) return dbErrorResponse(error, "Failed to create invite");

  return successResponse({ email, role, approved: false }, undefined, 201);
}

/** DELETE /api/staff/invites?email=... — withdraw an unused invite. */
export async function DELETE(request: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;
  const forbidden = requireRole(auth, "doctor");
  if (forbidden) return forbidden;

  const email = new URL(request.url).searchParams.get("email")?.trim().toLowerCase();
  if (!email) return errorResponse(ErrorCodes.VALIDATION_ERROR, "email is required", 422);

  const db = createServiceClient();
  const { error } = await db.from("staff_invites").delete().eq("email", email).is("accepted_at", null);
  if (error) return dbErrorResponse(error, "Failed to remove invite");
  return successResponse({ email });
}
