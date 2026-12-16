import { NextRequest } from 'next/server'
import { z } from 'zod'
import { requireAuth } from '@/lib/middleware/auth'
import { requireRole } from '@/lib/middleware/role'
import { createServiceClient } from '@/lib/supabase/server'
import { successResponse, errorResponse, ErrorCodes } from '@/lib/utils/response'

interface RouteParams { params: Promise<{ id: string }> }

const UpdateStaffSchema = z.object({
    role: z.enum(['doctor', 'frontdesk']),
    full_name: z.string().optional(),
})

/**
 * PUT /api/staff/[id]
 * Change a staff member's role (doctor only)
 */
export async function PUT(request: NextRequest, { params }: RouteParams) {
    const auth = await requireAuth()
    if (auth instanceof Response) return auth
    const forbidden = requireRole(auth, 'doctor')
    if (forbidden) return forbidden

    const { id } = await params
    if (!z.string().uuid().safeParse(id).success) {
        return errorResponse(ErrorCodes.VALIDATION_ERROR, 'Invalid ID format', 400)
    }

    let body: unknown
    try { body = await request.json() }
    catch { return errorResponse(ErrorCodes.VALIDATION_ERROR, 'Invalid JSON', 400) }

    const result = UpdateStaffSchema.safeParse(body)
    if (!result.success) return errorResponse(ErrorCodes.VALIDATION_ERROR, 'Validation failed', 422)

    const db = createServiceClient()
    const { data, error } = await db
        .from('profiles')
        .update(result.data as never)
        .eq('id', id)
        .select()
        .single()

    if (error || !data) return errorResponse(ErrorCodes.NOT_FOUND, 'Staff member not found', 404)
    return successResponse(data)
}
