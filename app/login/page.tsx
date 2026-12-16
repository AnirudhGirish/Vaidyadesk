import type { Metadata } from 'next'
import LoginClient from './LoginClient'
import { getPublicBranding } from '@/lib/clinic/settings'
import { PRODUCT_NAME, SHOW_MARKETING_SITE } from '@/lib/product'

export const metadata: Metadata = { title: 'Sign in' }
export const dynamic = 'force-dynamic'

export default async function LoginPage() {
  const b = await getPublicBranding()
  return (
    <LoginClient
      clinicName={b.clinic_name}
      tagline={b.tagline}
      logoUrl={b.logo_url}
      productName={PRODUCT_NAME}
      showHomeLink={SHOW_MARKETING_SITE}
    />
  )
}
