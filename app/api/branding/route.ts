import { getPublicBranding } from "@/lib/clinic/settings";

export const dynamic = "force-dynamic";

/**
 * GET /api/branding — public clinic identity for the login page and favicon.
 * Contains no patient or configuration data.
 */
export async function GET() {
  const branding = await getPublicBranding();
  return Response.json(
    { success: true, data: branding },
    { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" } },
  );
}
