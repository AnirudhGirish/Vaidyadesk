import type { Metadata } from 'next'
import { Cormorant_Garamond, DM_Sans, DM_Mono } from 'next/font/google'
import './globals.css'
import { ToastProvider } from '@/components/ui/Toast'
import { getPublicBranding } from '@/lib/clinic/settings'
import { brandCss } from '@/lib/clinic/theme'
import { PRODUCT_NAME, SHOW_MARKETING_SITE } from '@/lib/product'

const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-cormorant',
  display: 'swap',
})

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700'],
  variable: '--font-dm-sans',
  display: 'swap',
})

const dmMono = DM_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-dm-mono',
  display: 'swap',
})

// Branding comes from the database and can change at any time.
export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const b = await getPublicBranding()
  const name = b.clinic_name && b.clinic_name !== 'My Clinic' ? b.clinic_name : PRODUCT_NAME
  return {
    title: { default: name, template: `%s · ${name}` },
    description: b.tagline ?? `${name} — clinic management`,
    // Clinic deployments hold private data: keep them out of search engines.
    robots: SHOW_MARKETING_SITE ? undefined : { index: false, follow: false },
    ...(b.logo_url ? { icons: { icon: b.logo_url } } : {}),
  }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const b = await getPublicBranding()
  const css = brandCss(b.brand_primary_color, b.brand_accent_color)
  return (
    <html lang="en" className={`${cormorant.variable} ${dmSans.variable} ${dmMono.variable}`}>
      <head>{css && <style id="clinic-brand" dangerouslySetInnerHTML={{ __html: css }} />}</head>
      <body>
        <ToastProvider>
          {children}
        </ToastProvider>
      </body>
    </html>
  )
}
