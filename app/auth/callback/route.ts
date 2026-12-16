import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { createServiceClient } from '@/lib/supabase/server'
import type { Database } from '@/types/database'

/**
 * GET /auth/callback
 *
 * Supabase redirects here with ?code=... after Google sign-in or from a
 * password-reset email (with ?next=/account?reset=1).
 * We exchange the code for a session (setting session cookies server-side),
 * then redirect to the correct dashboard based on the user's role.
 */
export async function GET(request: NextRequest) {
    const { searchParams, origin } = new URL(request.url)
    const code = searchParams.get('code')
    // Where to land after sign-in (password reset → /account). Same-site paths only.
    const nextParam = searchParams.get('next')
    const next = nextParam && /^\/(?!\/)[\w\-/?=&.]*$/.test(nextParam) ? nextParam : null

    if (!code) {
        const expired = searchParams.get('error_code') === 'otp_expired' || /expired|invalid/i.test(searchParams.get('error_description') ?? '')
        return NextResponse.redirect(`${origin}/login?error=${expired ? 'link_expired' : 'auth_failed'}`)
    }

    const cookieStore = await cookies()

    // Anon client for code exchange — sets session cookies on the response
    const supabase = createServerClient<Database>(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
            cookies: {
                getAll() { return cookieStore.getAll() },
                setAll(cookiesToSet) {
                    try {
                        cookiesToSet.forEach(({ name, value, options }) =>
                            cookieStore.set(name, value, options),
                        )
                    } catch { /* ignore from Server Route context */ }
                },
            },
        },
    )

    const { data, error } = await supabase.auth.exchangeCodeForSession(code)

    if (error || !data.session) {
        console.error('Auth callback error:', error?.message)
        return NextResponse.redirect(`${origin}/login?error=${error && /expired|invalid|verifier/i.test(error.message) ? 'link_expired' : 'auth_failed'}`)
    }

    // Identity is confirmed above; read the staff profile with the service client.
    const adminClient = createServiceClient()

    const { data: profileData, error: profileError } = await adminClient
        .from('profiles')
        .select('role, is_active')
        .eq('id', data.session.user.id)
        .single()

    const profile = profileData as { role: string | null; is_active: boolean } | null

    if (profileError && profileError.code !== 'PGRST116') {
        console.error('Profile fetch error:', profileError)
        return NextResponse.redirect(`${origin}/login?error=profile_failed`)
    }

    // Signed in with Google but not invited/approved: end the session so the
    // account holds no access, and explain on the login page.
    if (!profile || !profile.role || !profile.is_active) {
        await supabase.auth.signOut()
        return NextResponse.redirect(`${origin}/login?error=pending`)
    }

    const roleMap: Record<string, string> = {
        doctor: '/doctor/dashboard',
        frontdesk: '/frontdesk/dashboard',
    }

    return NextResponse.redirect(`${origin}${next ?? roleMap[profile.role] ?? '/auth/redirect'}`)
}
