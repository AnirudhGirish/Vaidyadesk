import { redirect } from 'next/navigation'
import MarketingHome from '@/components/marketing/MarketingHome'
import { SHOW_MARKETING_SITE } from '@/lib/product'

/**
 * Clinic deployments go straight to sign-in. The product's own website
 * (NEXT_PUBLIC_MARKETING_SITE=true) shows the marketing page instead.
 */
export default function Home() {
  if (!SHOW_MARKETING_SITE) redirect('/login')
  return <MarketingHome />
}
