import { requireAuth } from "@/lib/middleware/auth";
import { requireRole } from "@/lib/middleware/role";
import { createServiceClient } from "@/lib/supabase/server";
import { successResponse } from "@/lib/utils/response";
import { dbErrorResponse } from "@/lib/utils/rpc";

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
