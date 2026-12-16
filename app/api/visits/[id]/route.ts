import { NextRequest } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/middleware/auth";
import { createServiceClient } from "@/lib/supabase/server";
import {
  successResponse,
  errorResponse,
  ErrorCodes,
} from "@/lib/utils/response";
import { updateVisitSchema } from "@/lib/validations/visit";
import type { Visit, VisitStatus, VisitWithPatient } from "@/types/database";
import { checkVisitTransition } from "@/lib/visits/status";
import { clinicToday } from "@/lib/clinic/settings";
import { dbErrorResponse } from "@/lib/utils/rpc";
import { autoMarkTreatmentSession } from "@/lib/utils/treatment";

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/visits/[id]
 * Get single visit with patient details
 */
export async function GET(request: NextRequest, { params }: RouteParams) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, "Invalid ID format", 400);
  }
  const db = createServiceClient();

  const { data, error } = await db
    .from("visits")
    .select(
      `
      *,
      patients (
        full_name,
        uhid,
        date_of_birth,
        gender
      )
    `,
    )
    .eq("id", id)
    .single();

  if (error || !data) {
    return errorResponse(ErrorCodes.NOT_FOUND, "Visit not found", 404);
  }

  // Hide internal_notes and doctor_notes from frontdesk
  if (auth.profile.role === "frontdesk") {
    const visitData = data as Visit & {
      internal_notes: string | null;
      doctor_notes: string | null;
    };
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { internal_notes, doctor_notes, ...safeData } = visitData;
    return successResponse(safeData);
  }

  return successResponse(data as VisitWithPatient);
}

/**
 * PUT /api/visits/[id]
 * Update visit (status, notes, etc.)
 */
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

  const result = updateVisitSchema.safeParse(body);
  if (!result.success) {
    return errorResponse(
      ErrorCodes.VALIDATION_ERROR,
      "Validation failed",
      422,
      result.error.flatten(),
    );
  }

  const db = createServiceClient();
  const isDoctor = auth.profile.role === "doctor";

  const { data: existing } = await db.from("visits").select("id, patient_id, status, visit_date").eq("id", id).maybeSingle();
  if (!existing) return errorResponse(ErrorCodes.NOT_FOUND, "Visit not found", 404);
  const current = existing as { id: string; patient_id: string; status: VisitStatus; visit_date: string };

  // Front desk may only move the visit through the queue, never edit clinical notes.
  const { doctor_notes, internal_notes, chief_complaint, current_symptoms, status } = result.data;
  if (!isDoctor && (doctor_notes !== undefined || internal_notes !== undefined || current_symptoms !== undefined)) {
    return errorResponse(ErrorCodes.FORBIDDEN, "Only the doctor can edit clinical notes", 403);
  }

  if (status !== undefined) {
    const check = checkVisitTransition(current.status, status, auth.profile.role);
    if (!check.ok) return errorResponse(ErrorCodes.CONFLICT, check.message, 409);
  }

  const update: Record<string, unknown> = {};
  if (status !== undefined) update.status = status;
  if (chief_complaint !== undefined) update.chief_complaint = chief_complaint;
  if (isDoctor) {
    if (doctor_notes !== undefined) update.doctor_notes = doctor_notes;
    if (internal_notes !== undefined) update.internal_notes = internal_notes;
    if (current_symptoms !== undefined) update.current_symptoms = current_symptoms;
  }
  if (Object.keys(update).length === 0) return successResponse(current);

  const { data, error } = await db.from("visits").update(update as never).eq("id", id).select().single();
  if (error || !data) return dbErrorResponse(error, "Failed to update visit");

  let notice: string | undefined;
  let sessionMarked: string | undefined;
  if (status === "completed" && current.status !== "completed") {
    const today = await clinicToday();
    const r = await autoMarkTreatmentSession(db, current.patient_id, current.visit_date <= today ? current.visit_date : today, auth.userId);
    notice = r.notice;
    sessionMarked = r.marked;
  }

  return successResponse({ ...(data as Visit), notice, session_marked: sessionMarked });
}
