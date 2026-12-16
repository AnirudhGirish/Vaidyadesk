import type { Metadata } from 'next'
import { LegalPage, Section } from '@/components/legal/LegalPage'
import { getClinicSettings } from '@/lib/clinic/settings'
import { aiConfigured } from '@/lib/ai/gemini'

export const metadata: Metadata = { title: 'Privacy Notice' }
export const dynamic = 'force-dynamic'

/**
 * Template privacy notice for a clinic deployment. Each clinic is the data
 * fiduciary for its patients and should have this reviewed by its own adviser.
 */
export default async function PrivacyPage() {
    const s = await getClinicSettings()
    const contact = [s.address, s.phone, s.email].filter(Boolean).join(' · ')
    const aiOn = s.ai_enabled && aiConfigured()

    return (
        <LegalPage title="Privacy Notice" updated="16 December 2026" clinicName={s.clinic_name} logoUrl={s.logo_url}>
            <p>
                This notice explains how <strong>{s.clinic_name}</strong> (&ldquo;the clinic&rdquo;, &ldquo;we&rdquo;) handles personal data in its
                patient management system, in line with India&apos;s Digital Personal Data Protection Act, 2023 and applicable medical
                record-keeping rules.
            </p>

            <Section title="Who is responsible">
                <p>The clinic decides why and how your data is used and is responsible for it. {contact && <>Contact: {contact}.</>}</p>
            </Section>

            <Section title="What we collect">
                <ul className="list-disc pl-6 space-y-1">
                    <li><strong>Patients:</strong> name, date of birth, gender, contact details, address, emergency contact, referral source.</li>
                    <li><strong>Health records:</strong> complaints, symptoms, examination notes, assessments, prescriptions, treatment plans and sessions.</li>
                    <li><strong>Billing:</strong> invoices, payments, refunds and outstanding balances.</li>
                    <li><strong>Staff:</strong> name and email used to sign in (email and password, or a Google account), role, and an activity log of changes made.</li>
                </ul>
            </Section>

            <Section title="Why we use it">
                <p>To provide and record your care, schedule visits, dispense medicines, issue invoices and GST records, keep the clinic&apos;s
                    accounts, and meet legal obligations. We do not sell personal data or use it for advertising.</p>
            </Section>

            <Section title="Who processes it for us">
                <ul className="list-disc pl-6 space-y-1">
                    <li><strong>Supabase</strong> — database, file storage and sign-in infrastructure.</li>
                    <li><strong>Vercel</strong> (or the clinic&apos;s chosen host) — runs the application.</li>
                    <li><strong>Google</strong> — optional staff sign-in with Google accounts.</li>
                    {aiOn && (
                        <li>
                            <strong>Google Gemini API</strong> — optional AI features (writing clinical notes, summarising a patient&apos;s history,
                            matching prescriptions to the medicine list, answering questions about clinic totals). Only the text needed for the
                            task is sent. Names, phone numbers, email addresses and patient IDs are removed first, and report questions are
                            answered from totals only. AI output is a draft that the doctor reviews.
                        </li>
                    )}
                </ul>
                <p>These providers act on the clinic&apos;s instructions under their data-processing terms. Data may be stored or processed
                    outside India where those providers operate.</p>
            </Section>

            <Section title="How long we keep it">
                <p>Medical and billing records are kept for as long as the law requires the clinic to keep them, and then deleted or
                    anonymised. Invoices are never deleted; cancelled invoices are kept and marked cancelled. The activity log cannot be edited.</p>
            </Section>

            <Section title="Your rights">
                <p>You can ask the clinic for a summary of your data, to correct it, or to erase it where the law allows; to withdraw consent
                    for optional uses; and to nominate someone to act for you. You can complain to the clinic using the contact details above
                    and, if not resolved, to the Data Protection Board of India.</p>
            </Section>

            <Section title="Security">
                <p>Access requires an approved staff account. Front-desk staff cannot see clinical notes. All changes to records are logged.
                    Data is encrypted in transit and at rest by our providers.</p>
            </Section>
        </LegalPage>
    )
}
