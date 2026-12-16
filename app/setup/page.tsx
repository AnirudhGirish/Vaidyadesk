import type { Metadata } from 'next'
import { getSetupStatus, setupTokenRequired } from '@/lib/setup/status'
import { getAuthProviders } from '@/lib/auth/providers'
import { PRODUCT_NAME } from '@/lib/product'
import { SetupClient } from './SetupClient'

export const metadata: Metadata = { title: 'Set up your clinic' }
export const dynamic = 'force-dynamic'

export default async function SetupPage() {
    const status = await getSetupStatus()
    const providers = status.stage === 'setup' ? await getAuthProviders() : { google: false, email: true }

    return (
        <SetupClient
            productName={PRODUCT_NAME}
            stage={status.stage}
            env={status.env}
            projectRef={status.projectRef}
            dbError={status.database.error}
            pending={status.database.pending.map(m => m.file)}
            isFreshDatabase={status.database.reachable && status.database.version === null}
            tokenRequired={setupTokenRequired()}
            tokenConfigured={!!process.env.SETUP_TOKEN}
            googleEnabled={providers.google}
        />
    )
}
