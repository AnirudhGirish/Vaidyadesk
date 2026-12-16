import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/middleware/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { successResponse, errorResponse, ErrorCodes } from "@/lib/utils/response";
import { dbErrorResponse } from "@/lib/utils/rpc";
import { createPatientSchema } from "@/lib/validations/patient";
import { createAuditLog } from "@/lib/utils/audit";
import { pageParams, sanitizeSearch } from "@/lib/utils/pagination";
import type { PatientListResponse } from "@/types/api";

const LIST_COLUMNS =
  "id, uhid, full_name, date_of_birth, gender, phone, email, city, patient_type, is_active, created_at";

/**
 * GET /api/patients — active patients, newest first.
 * Query: search (name, phone or UHID), page, per_page
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const sp = new URL(request.url).searchParams;
  const { page, perPage, from, to } = pageParams(sp);
  const search = sanitizeSearch(sp.get("search"));

  const db = createServiceClient();
  let query = db
    .from("patients")
    .select(LIST_COLUMNS, { count: "exact" })
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .range(from, to);

  if (search) {
    query = query.or(`full_name.ilike.%${search}%,phone.ilike.%${search}%,uhid.ilike.%${search}%`);
  }

  const { data, error, count } = await query;
  if (error) return dbErrorResponse(error, "Failed to fetch patients");

  return successResponse(data as PatientListResponse[], { total: count ?? 0, page, per_page: perPage });
}

/**
 * POST /api/patients — register a patient (UHID generated in the database).
 *
 * Several family members often share one mobile number, so a matching phone
 * is not an error: the API returns 409 DUPLICATE_PHONE with the existing
 * patients, and the client may resend with `confirm_duplicate_phone: true`.
 */
export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, "Invalid JSON body", 400);
  }

  const confirmDuplicate =
    typeof body === "object" && body !== null && (body as Record<string, unknown>).confirm_duplicate_phone === true;
  if (typeof body === "object" && body !== null) delete (body as Record<string, unknown>).confirm_duplicate_phone;

  const result = createPatientSchema.safeParse(body);
  if (!result.success) {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, "Validation failed", 422, result.error.flatten());
  }

  const db = createServiceClient();

  if (!confirmDuplicate) {
    const { data: matches } = await db
      .from("patients")
      .select("id, uhid, full_name, date_of_birth")
      .eq("phone", result.data.phone)
      .eq("is_active", true)
      .limit(5);
    if (matches && matches.length > 0) {
      return errorResponse(
        "DUPLICATE_PHONE",
        "This phone number is already registered. Is this a new family member?",
        409,
        { matches },
      );
    }
  }

  const { data: patient, error } = await db
    .from("patients")
    .insert({ ...result.data, email: result.data.email || null, created_by: auth.userId } as never)
    .select()
    .single();

  if (error || !patient) return dbErrorResponse(error, "Failed to register patient");

  const record = patient as { id: string; [key: string]: unknown };
  await createAuditLog(auth, "patients", record.id, "create", null, record);

  return successResponse(patient, undefined, 201);
}
