import { requireAuth } from "@/lib/middleware/auth";
import { requireRole } from "@/lib/middleware/role";
import { createServiceClient } from "@/lib/supabase/server";
import { successResponse } from "@/lib/utils/response";
import { dbErrorResponse } from "@/lib/utils/rpc";
import { NextRequest } from "next/server";
import { z } from "zod";
import { errorResponse, ErrorCodes } from "@/lib/utils/response";
import { createAuditLog } from "@/lib/utils/audit";
import { passwordSchema, upsertPasswordAccount, findUserIdByEmail } from "@/lib/auth/accounts";

/** GET /api/staff — staff accounts (approved and pending) plus open invites. Doctor only. */
export async function GET() {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;
  const forbidden = requireRole(auth, "doctor");
  if (forbidden) return forbidden;

  const db = createServiceClient();
  const [staff, invites] = await Promise.all([
    db.from("profiles")
      .select("id, email, full_name, role, is_active, approved_at, created_at")
      .order("is_active", { ascending: true })
      .order("created_at", { ascending: false }),
    db.from("staff_invites").select("email, role, created_at, accepted_at").is("accepted_at", null).order("created_at"),
  ]);

  if (staff.error) return dbErrorResponse(staff.error, "Failed to fetch staff");
  return successResponse({ staff: staff.data ?? [], invites: invites.data ?? [] });
}

const CreateStaffSchema = z.object({
  full_name: z.string().trim().min(2, "Enter the person's name").max(100),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  role: z.enum(["doctor", "frontdesk"]),
  password: passwordSchema,
});

/**
 * POST /api/staff — create a staff login with email + temporary password.
 * The account is active immediately; the person can change the password
 * from My account. Doctor only.
 */
export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;
  const forbidden = requireRole(auth, "doctor");
  if (forbidden) return forbidden;

  const parsed = CreateStaffSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, parsed.error.issues[0]?.message ?? "Check the form", 422);
  }
  const { full_name, email, role, password } = parsed.data;
  const db = createServiceClient();

  if (await findUserIdByEmail(db, email)) {
    return errorResponse(ErrorCodes.CONFLICT, "An account with this email already exists. Approve it or set its password from the staff list.", 409);
  }

  // The invite makes the sign-up trigger create the profile with this role, already approved.
  const { error: inviteError } = await db
    .from("staff_invites")
    .upsert({ email, role, invited_by: auth.userId, accepted_at: null } as never, { onConflict: "email" });
  if (inviteError) return dbErrorResponse(inviteError, "Could not prepare the account");

  let userId: string;
  try {
    userId = (await upsertPasswordAccount(db, { email, password, fullName: full_name })).userId;
  } catch (e) {
    await db.from("staff_invites").delete().eq("email", email).is("accepted_at", null);
    return errorResponse(ErrorCodes.VALIDATION_ERROR, e instanceof Error ? e.message : "Could not create the account", 422);
  }

  await db
    .from("profiles")
    .update({ full_name, role, is_active: true, approved_by: auth.userId, approved_at: new Date().toISOString() } as never)
    .eq("id", userId);
  await createAuditLog(auth, "profiles", userId, "create", null, { email, role, full_name, method: "password" });
  return successResponse({ id: userId, email, role }, undefined, 201);
}
