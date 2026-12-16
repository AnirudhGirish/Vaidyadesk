import { createServiceClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * GET /api/health — uptime check for monitoring.
 * Reports only whether the app can reach its database.
 */
export async function GET() {
  const started = Date.now();
  try {
    const db = createServiceClient();
    const { error } = await db.from("clinic_settings").select("id", { head: true, count: "exact" });
    const ok = !error;
    return Response.json(
      { status: ok ? "ok" : "degraded", db: ok ? "ok" : "error", latency_ms: Date.now() - started },
      { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json({ status: "down", db: "error" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
