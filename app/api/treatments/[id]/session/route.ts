import { NextRequest } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/middleware/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { callRpc } from "@/lib/supabase/rpc";
import { successResponse, errorResponse, ErrorCodes } from "@/lib/utils/response";
import { dbErrorResponse } from "@/lib/utils/rpc";
import { clinicToday } from "@/lib/clinic/settings";

interface RouteParams {
  params: Promise<{ id: string }>;
}

const MarkSessionSchema = z.object({
  session_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().max(500).optional(),
});

/**
 * POST /api/treatments/[id]/session
 * Records one session atomically; the course completes on its last session.
 */
export async function POST(request: NextRequest, { params }: RouteParams) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, "Invalid ID format", 400);
  }

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    /* empty body is allowed */
  }
  const parsed = MarkSessionSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, "Validation failed", 422, parsed.error.flatten());
  }

  const today = await clinicToday();
  const date = parsed.data.session_date ?? today;
  if (date > today) {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, "A session cannot be recorded for a future date", 422);
  }

  const db = createServiceClient();
  const { data, error } = await callRpc<{ session: unknown; treatment: unknown }>(db, "mark_treatment_session", {
    p_treatment_id: id,
    p_session_date: date,
    p_notes: parsed.data.notes ?? null,
    p_actor: auth.userId,
  });
  if (error || !data) return dbErrorResponse(error, "Failed to record session");
  return successResponse(data, undefined, 201);
}
