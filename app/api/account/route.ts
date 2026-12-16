import { NextRequest } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/middleware/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { successResponse, errorResponse, ErrorCodes } from "@/lib/utils/response";
import { dbErrorResponse } from "@/lib/utils/rpc";

const Body = z.object({ full_name: z.string().trim().min(2, "Enter your name").max(100) });

/** PUT /api/account — the signed-in person updates their own display name. */
export async function PUT(request: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorResponse(ErrorCodes.VALIDATION_ERROR, parsed.error.issues[0]?.message ?? "Invalid", 422);
  const { data, error } = await createServiceClient()
    .from("profiles")
    .update({ full_name: parsed.data.full_name } as never)
    .eq("id", auth.userId)
    .select("full_name")
    .single();
  if (error) return dbErrorResponse(error, "Could not update your name");
  return successResponse(data);
}
