import { getSetupStatus } from "@/lib/setup/status";
import { migrationScript } from "@/lib/setup/migrations";

/**
 * GET /api/setup/sql — the SQL this database still needs, ready to paste into
 * the Supabase SQL editor. Only served while the database is behind; the
 * migrations themselves are public in the repository.
 */
export async function GET() {
  const status = await getSetupStatus();
  if (status.stage !== "database" || !status.database.reachable) {
    return new Response("Nothing to apply.", { status: 404, headers: { "Content-Type": "text/plain" } });
  }
  const sql = await migrationScript(status.database.pending);
  return new Response(sql, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Disposition": 'inline; filename="clinic-setup.sql"',
    },
  });
}
