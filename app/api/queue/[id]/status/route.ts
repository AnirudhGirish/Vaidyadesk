import { NextRequest } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/middleware/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { successResponse, errorResponse, ErrorCodes } from "@/lib/utils/response";
import { dbErrorResponse } from "@/lib/utils/rpc";
import { autoMarkTreatmentSession } from "@/lib/utils/treatment";
import { checkVisitTransition } from "@/lib/visits/status";
import { clinicToday } from "@/lib/clinic/settings";
import type { VisitStatus } from "@/types/database";

interface RouteParams {
  params: Promise<{ id: string }>;
}

const UpdateQueueStatusSchema = z.object({
  status: z.enum(["waiting", "with_doctor", "completed", "cancelled"]),
});

/** PUT /api/queue/[id]/status — move a visit through the queue. */
export async function PUT(request: NextRequest, { params }: RouteParams) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, "Invalid ID format", 400);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, "Invalid JSON body", 400);
  }
  const result = UpdateQueueStatusSchema.safeParse(body);
  if (!result.success) {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, "Validation failed", 422, result.error.flatten());
  }

  const db = createServiceClient();
  const { data: visit } = await db.from("visits").select("id, patient_id, status, visit_date").eq("id", id).maybeSingle();
  if (!visit) return errorResponse(ErrorCodes.NOT_FOUND, "Visit not found", 404);
  const current = visit as { id: string; patient_id: string; status: VisitStatus; visit_date: string };

  const check = checkVisitTransition(current.status, result.data.status, auth.profile.role);
  if (!check.ok) return errorResponse(ErrorCodes.CONFLICT, check.message, 409);

  const { data: updated, error } = await db
    .from("visits")
    .update({ status: result.data.status } as never)
    .eq("id", id)
    .eq("status", current.status) // optimistic lock: someone else may have moved it
    .select()
    .maybeSingle();

  if (error) return dbErrorResponse(error, "Failed to update status");
  if (!updated) return errorResponse(ErrorCodes.CONFLICT, "This visit was just updated by someone else. Refresh and try again.", 409);

  let notice: string | undefined;
  let sessionMarked: string | undefined;
  if (result.data.status === "completed" && current.status !== "completed") {
    const today = await clinicToday();
    const r = await autoMarkTreatmentSession(db, current.patient_id, current.visit_date <= today ? current.visit_date : today, auth.userId);
    notice = r.notice;
    sessionMarked = r.marked;
  }

  return successResponse({ ...(updated as object), notice, session_marked: sessionMarked });
}
