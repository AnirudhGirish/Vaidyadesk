import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getStaffSession } from '@/lib/server/session'
import { PageHeader } from '@/components/ui/PageHeader'
import { AccountClient } from './AccountClient'

export const metadata: Metadata = { title: 'My account' }

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ reset?: string }> }) {
    const auth = await getStaffSession()
    if (!auth) redirect('/auth/redirect')
    const { reset } = await searchParams
    return (
        <div className="animate-fade-in max-w-2xl">
            <PageHeader title="My account" subtitle="Your name, sign-in email and password" />
            <AccountClient
                fullName={auth.profile.full_name ?? ''}
                email={auth.profile.email}
                role={auth.profile.role}
                resetMode={reset === '1'}
            />
        </div>
    )
}
