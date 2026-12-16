import type { createServiceClient } from "@/lib/supabase/server";
import { callRpc } from "@/lib/supabase/rpc";

type Db = ReturnType<typeof createServiceClient>;

export interface AutoMarkResult {
  /** Name of the course a session was recorded against. */
  marked?: string;
  /** Message for staff when a session could not be recorded automatically. */
  notice?: string;
}

/**
 * When a visit is completed, record today's session on the patient's treatment
 * course — but only when it is unambiguous: exactly one active course with
 * sessions remaining and nothing recorded today. Otherwise staff are told to
 * mark the session manually. Never throws: visit completion must not fail.
 */
export async function autoMarkTreatmentSession(
  db: Db,
  patientId: string,
  sessionDate: string,
  actorId: string,
): Promise<AutoMarkResult> {
  try {
    const { data, error } = await db
      .from("patient_treatments")
      .select("id, service_name, sessions_consumed, sessions_total")
      .eq("patient_id", patientId)
      .eq("status", "active");
    if (error) return { notice: "Could not check treatment courses. Mark the session manually if needed." };

    const open = ((data ?? []) as Array<{ id: string; service_name: string; sessions_consumed: number; sessions_total: number }>)
      .filter((t) => t.sessions_consumed < t.sessions_total);
    if (open.length === 0) return {};
    if (open.length > 1) {
      return { notice: `Patient has ${open.length} active treatment courses. Mark today's session on the right one.` };
    }

    const { error: rpcError } = await callRpc(db, "mark_treatment_session", {
      p_treatment_id: open[0].id,
      p_session_date: sessionDate,
      p_notes: "Recorded on visit completion",
      p_actor: actorId,
    });
    if (rpcError) {
      if (rpcError.message?.includes("already recorded")) return {};
      return { notice: "Visit completed, but today's treatment session could not be recorded. Please mark it manually." };
    }
    return { marked: open[0].service_name };
  } catch {
    return { notice: "Visit completed, but today's treatment session could not be recorded. Please mark it manually." };
  }
}
