import { redirect } from 'next/navigation'
import { getStaffSession } from '@/lib/server/session'
import { getPublicBranding } from '@/lib/clinic/settings'
import { Sidebar } from '@/components/layout/Sidebar'
import { BottomDock } from '@/components/layout/BottomDock'
import { MobileHeader } from '@/components/layout/MobileHeader'
import { ClinicProvider } from '@/components/clinic/ClinicContext'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
    const auth = await getStaffSession()

    if (!auth) {
        // Signed in but not approved (or signed out): /auth/redirect ends the
        // session and explains, which avoids a /login ⇄ app redirect loop.
        redirect('/auth/redirect')
    }
    const session = { role: auth.profile.role, fullName: auth.profile.full_name, email: auth.profile.email }
    const brand = await getPublicBranding()

    return (
        <ClinicProvider value={{ clinicName: brand.clinic_name, practiceType: brand.practice_type }}>
        <div className="flex h-screen overflow-hidden" style={{ background: 'var(--color-warm-50)' }}>
            <Sidebar
                role={session.role}
                fullName={session.fullName}
                email={session.email}
                clinicName={brand.clinic_name}
                tagline={brand.tagline}
                logoUrl={brand.logo_url}
            />
            <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
                <MobileHeader title={brand.clinic_name} logoUrl={brand.logo_url} />
                <main className="flex-1 overflow-y-auto">
                    <div className="p-4 md:p-8 max-w-[1280px] mx-auto animate-fade-in">
                        {children}
                    </div>
                    {/* Spacer for mobile bottom dock */}
                    <div className="h-20 md:hidden" />
                </main>
            </div>
            <BottomDock role={session.role} />
        </div>
        </ClinicProvider>
    )
}
