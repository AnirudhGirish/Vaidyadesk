import { NextRequest } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/middleware/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { successResponse, errorResponse, ErrorCodes } from "@/lib/utils/response";
import { dbErrorResponse } from "@/lib/utils/rpc";
import { clinicToday } from "@/lib/clinic/settings";

type QueueRow = {
  id: string;
  patient_id: string;
  visit_type: string;
  visit_time: string | null;
  chief_complaint: string | null;
  status: string;
  created_at: string;
  patients: {
    id: string; full_name: string; uhid: string; phone: string;
    date_of_birth: string; gender: string; patient_type: string;
  } | null;
};

/**
 * GET /api/queue — today's queue (clinic timezone).
 * Token numbers follow arrival order over the whole day, so cancelling a visit
 * never renumbers the patients behind it.
 */
export async function GET() {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const today = await clinicToday();
  const db = createServiceClient();

  const { data, error } = await db
    .from("visits")
    .select(
      `id, patient_id, visit_type, visit_time, chief_complaint, status, created_at,
       patients(id, full_name, uhid, phone, date_of_birth, gender, patient_type)`,
    )
    .eq("visit_date", today)
    .order("created_at", { ascending: true });

  if (error) return dbErrorResponse(error, "Failed to fetch queue");

  const queue = ((data ?? []) as QueueRow[])
    .map((v, index) => ({ ...v, token: index + 1 }))
    .filter((v) => v.status !== "cancelled");

  return successResponse(queue, undefined);
}

const AddToQueueSchema = z.object({
  patient_id: z.string().uuid(),
  visit_type: z.enum(["walkin", "appointment"]).default("walkin"),
  visit_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  chief_complaint: z.string().max(500).optional(),
});

/** POST /api/queue — add a patient to today's queue (creates a visit). */
export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, "Invalid JSON body", 400);
  }

  const result = AddToQueueSchema.safeParse(body);
  if (!result.success) {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, "Validation failed", 422, result.error.flatten());
  }

  const db = createServiceClient();
  const { data: patient } = await db
    .from("patients")
    .select("id")
    .eq("id", result.data.patient_id)
    .eq("is_active", true)
    .maybeSingle();
  if (!patient) return errorResponse(ErrorCodes.NOT_FOUND, "Patient not found", 404);

  const today = await clinicToday();

  // A unique index enforces one active visit per patient per day; a duplicate
  // insert surfaces as 409 below even under concurrent clicks.
  const { data: visit, error } = await db
    .from("visits")
    .insert({
      patient_id: result.data.patient_id,
      visit_date: today,
      visit_time: result.data.visit_time ?? null,
      visit_type: result.data.visit_type,
      chief_complaint: result.data.chief_complaint || null,
      status: "waiting",
      created_by: auth.userId,
    } as never)
    .select()
    .single();

  if (error || !visit) return dbErrorResponse(error, "Patient is already in today's queue");
  return successResponse(visit, undefined, 201);
}
