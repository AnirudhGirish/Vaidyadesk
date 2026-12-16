import type { AuthContext } from "@/lib/middleware/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { getClinicSettings } from "@/lib/clinic/settings";
import { errorResponse, ErrorCodes } from "@/lib/utils/response";
import { AIError, aiConfigured } from "@/lib/ai/gemini";

const PER_USER_PER_MINUTE = Number(process.env.AI_RATE_PER_MINUTE ?? 20);
const PER_CLINIC_PER_DAY = Number(process.env.AI_DAILY_LIMIT ?? 1000);

/**
 * Checks that AI may be used right now: configured on the server, switched on
 * by the clinic, and within rate limits (counted in the database so limits
 * hold across serverless instances). Returns an error Response or null.
 */
export async function requireAI(auth: AuthContext): Promise<Response | null> {
  if (!aiConfigured()) {
    return errorResponse("AI_DISABLED", "AI features are not set up on this installation", 503);
  }
  const settings = await getClinicSettings();
  if (!settings.ai_enabled) {
    return errorResponse("AI_DISABLED", "AI features are turned off. The doctor can enable them in Settings.", 403);
  }

  const db = createServiceClient();
  const minuteAgo = new Date(Date.now() - 60_000).toISOString();
  const dayAgo = new Date(Date.now() - 86_400_000).toISOString();
  const [mine, all] = await Promise.all([
    db.from("ai_usage_logs" as never).select("id", { count: "exact", head: true }).eq("actor", auth.userId).gte("created_at", minuteAgo),
    db.from("ai_usage_logs" as never).select("id", { count: "exact", head: true }).gte("created_at", dayAgo),
  ]);
  if ((mine.count ?? 0) >= PER_USER_PER_MINUTE) {
    return errorResponse(ErrorCodes.TOO_MANY_REQUESTS, "Too many AI requests. Wait a minute and try again.", 429);
  }
  if ((all.count ?? 0) >= PER_CLINIC_PER_DAY) {
    return errorResponse(ErrorCodes.TOO_MANY_REQUESTS, "The clinic's daily AI limit has been reached.", 429);
  }
  return null;
}

export function aiErrorResponse(e: unknown): Response {
  if (e instanceof AIError) {
    const status = e.code === "NOT_CONFIGURED" ? 503 : e.code === "TIMEOUT" ? 504 : 502;
    return errorResponse("AI_ERROR", e.message, status);
  }
  console.error("AI feature error:", e);
  return errorResponse(ErrorCodes.INTERNAL_ERROR, "Something went wrong with the AI request", 500);
}
