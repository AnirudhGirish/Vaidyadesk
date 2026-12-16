import type { Metadata } from 'next'
import { LegalPage, Section } from '@/components/legal/LegalPage'
import { getClinicSettings } from '@/lib/clinic/settings'
import { PRODUCT_NAME } from '@/lib/product'

export const metadata: Metadata = { title: 'Terms of Use' }
export const dynamic = 'force-dynamic'

/** Terms of use for staff of a clinic deployment (template). */
export default async function TermsPage() {
    const s = await getClinicSettings()
    return (
        <LegalPage title="Terms of Use" updated="16 December 2026" clinicName={s.clinic_name} logoUrl={s.logo_url}>
            <p>These terms apply to everyone who signs in to the {s.clinic_name} system, which runs on {PRODUCT_NAME}.</p>

            <Section title="Access">
                <p>Accounts are personal. Access is granted by the clinic&apos;s doctor or administrator and can be removed at any time.
                    Do not share your password or Google account, or leave a signed-in device unattended.</p>
            </Section>

            <Section title="Confidentiality">
                <p>Patient information is confidential. Look at and change records only when it is needed for your work at the clinic.
                    Every change is recorded with your name and the time.</p>
            </Section>

            <Section title="Clinical responsibility">
                <p>The system helps with records, billing and scheduling. Clinical decisions remain the responsibility of the treating
                    practitioner. AI-generated text, summaries and matches are drafts that must be checked before use.</p>
            </Section>

            <Section title="Billing records">
                <p>Invoices cannot be deleted. Mistakes are corrected by cancelling the invoice with a reason and issuing a new one;
                    refunds are recorded as separate entries.</p>
            </Section>

            <Section title="Availability">
                <p>The clinic aims to keep the system available but it may occasionally be unavailable for maintenance or because of
                    service-provider outages. Keep a paper fallback for urgent care.</p>
            </Section>
        </LegalPage>
    )
}
