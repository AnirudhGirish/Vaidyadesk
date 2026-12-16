import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import LoginClient from './LoginClient'
import { getPublicBranding } from '@/lib/clinic/settings'
import { getAuthProviders } from '@/lib/auth/providers'
import { isSetupDone } from '@/lib/setup/status'
import { PRODUCT_NAME, SHOW_MARKETING_SITE } from '@/lib/product'

export const metadata: Metadata = { title: 'Sign in' }
export const dynamic = 'force-dynamic'

export default async function LoginPage() {
  // A new install has no accounts yet: the setup wizard creates the owner.
  if (!(await isSetupDone())) redirect('/setup')

  const [b, providers] = await Promise.all([getPublicBranding(), getAuthProviders()])
  return (
    <LoginClient
      clinicName={b.clinic_name}
      tagline={b.tagline}
      logoUrl={b.logo_url}
      productName={PRODUCT_NAME}
      showHomeLink={SHOW_MARKETING_SITE}
      googleEnabled={providers.google}
    />
  )
}
