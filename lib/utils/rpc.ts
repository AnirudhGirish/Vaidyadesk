import { errorResponse, ErrorCodes } from "@/lib/utils/response";

/**
 * Database functions raise errors as "CODE: human message"
 * (e.g. "CONFLICT: bill is cancelled"). Map them to API responses.
 */
const STATUS: Record<string, { code: string; status: number }> = {
  VALIDATION: { code: ErrorCodes.VALIDATION_ERROR, status: 422 },
  NOT_FOUND: { code: ErrorCodes.NOT_FOUND, status: 404 },
  CONFLICT: { code: ErrorCodes.CONFLICT, status: 409 },
  INSUFFICIENT_STOCK: { code: ErrorCodes.CONFLICT, status: 409 },
};

export function parseDbError(message: string | undefined | null): { code: string; status: number; message: string } | null {
  const m = /^([A-Z_]+):\s*([\s\S]+)$/.exec(message ?? "");
  if (!m || !STATUS[m[1]]) return null;
  const msg = m[2].charAt(0).toUpperCase() + m[2].slice(1);
  return { ...STATUS[m[1]], message: msg };
}

/** Turns a Supabase/PostgREST error into a safe API response. */
export function dbErrorResponse(error: { message?: string; code?: string } | null, fallback: string): Response {
  const parsed = parseDbError(error?.message);
  if (parsed) return errorResponse(parsed.code, parsed.message, parsed.status);
  // Unique violations (e.g. patient already in today's queue).
  if (error?.code === "23505") return errorResponse(ErrorCodes.CONFLICT, fallback, 409);
  console.error(fallback, error);
  return errorResponse(ErrorCodes.INTERNAL_ERROR, fallback, 500);
}
