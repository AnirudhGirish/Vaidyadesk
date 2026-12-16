import { createAuthClient } from "@/lib/supabase/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { errorResponse, ErrorCodes } from "@/lib/utils/response";
import type { Profile } from "@/types/database";

export type AuthContext = {
  userId: string;
  profile: Profile;
};

/**
 * Require an authenticated, approved staff member.
 *
 * Call at the top of every API route handler. Verifies the session with the
 * auth server (getUser, not getSession) and loads the staff profile.
 * Accounts that signed in but were never invited/approved are rejected.
 */
export async function requireAuth(): Promise<AuthContext | Response> {
  const auth = await createAuthClient();
  const {
    data: { user },
    error,
  } = await auth.auth.getUser();

  if (error || !user) {
    return errorResponse(ErrorCodes.UNAUTHORIZED, "Authentication required", 401);
  }

  const db = createServiceClient();
  const { data: profile, error: profileError } = await db
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    return errorResponse(ErrorCodes.UNAUTHORIZED, "Profile not found", 401);
  }

  const p = profile as Profile;
  if (!p.is_active) {
    return errorResponse(
      ErrorCodes.FORBIDDEN,
      "Your account is waiting for approval by the clinic administrator",
      403,
      { reason: "PENDING_APPROVAL" },
    );
  }

  return { userId: user.id, profile: p };
}
