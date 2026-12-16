/**
 * Visit status rules shared by the queue and visit endpoints.
 *
 *   waiting → with_doctor → completed
 *   waiting | with_doctor → cancelled   (doctor only)
 *   with_doctor → waiting                (send back to queue)
 *   completed → with_doctor              (doctor re-opens a consultation)
 */
import type { UserRole, VisitStatus } from "@/types/database";

const TRANSITIONS: Record<VisitStatus, VisitStatus[]> = {
  waiting: ["with_doctor", "cancelled"],
  with_doctor: ["completed", "waiting", "cancelled"],
  completed: ["with_doctor"],
  cancelled: [],
};

export function checkVisitTransition(
  from: VisitStatus,
  to: VisitStatus,
  role: UserRole,
): { ok: true } | { ok: false; message: string } {
  if (from === to) return { ok: true };
  if (!TRANSITIONS[from]?.includes(to)) {
    return { ok: false, message: `A visit cannot move from ${from.replace("_", " ")} to ${to.replace("_", " ")}` };
  }
  if (role !== "doctor" && (to === "cancelled" || from === "completed")) {
    return { ok: false, message: "Only the doctor can cancel or re-open a visit" };
  }
  return { ok: true };
}
