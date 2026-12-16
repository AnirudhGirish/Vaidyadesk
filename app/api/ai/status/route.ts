import { requireAuth } from "@/lib/middleware/auth";
import { successResponse } from "@/lib/utils/response";
import { getClinicSettings } from "@/lib/clinic/settings";
import { aiConfigured } from "@/lib/ai/gemini";

/** GET /api/ai/status — whether AI features should be shown to this user. */
export async function GET() {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;
  const settings = await getClinicSettings();
  return successResponse({
    enabled: aiConfigured() && settings.ai_enabled,
    configured: aiConfigured(),
  });
}
