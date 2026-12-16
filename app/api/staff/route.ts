import { NextRequest } from 'next/server'
import { requireAuth } from '@/lib/middleware/auth'
import { requireRole } from '@/lib/middleware/role'
import { createServiceClient } from '@/lib/supabase/server'
import { successResponse, errorResponse, ErrorCodes } from '@/lib/utils/response'

/**
 * GET /api/staff
 * List all staff profiles (doctor only)
 */
export async function GET() {
    const auth = await requireAuth()
    if (auth instanceof Response) return auth
    const forbidden = requireRole(auth, 'doctor')
    if (forbidden) return forbidden

    const db = createServiceClient()
    const { data, error } = await db
        .from('profiles')
        .select('id, email, full_name, role, created_at')
        .order('created_at', { ascending: false })

    if (error) return errorResponse(ErrorCodes.INTERNAL_ERROR, 'Failed to fetch staff', 500)
    return successResponse(data)
}

/**
 * PUT /api/staff/[id]
 * Update a staff member's role (doctor only)
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function PUT(request: NextRequest) {
    return errorResponse(ErrorCodes.NOT_FOUND, 'Use /api/staff/[id] route', 404)
}
