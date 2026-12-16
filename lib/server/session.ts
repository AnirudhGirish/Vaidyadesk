import { cache } from "react";
import { requireAuth, type AuthContext } from "@/lib/middleware/auth";

/** Signed-in, approved staff member for server components (null otherwise). */
export const getStaffSession = cache(async (): Promise<AuthContext | null> => {
  const auth = await requireAuth();
  return auth instanceof Response ? null : auth;
});
