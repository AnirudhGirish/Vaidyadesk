import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { BrandMark } from '@/components/common/BrandMark'
import { PRODUCT_NAME } from '@/lib/product'

export function LegalPage({
    title, updated, clinicName, logoUrl, children,
}: { title: string; updated: string; clinicName: string; logoUrl?: string | null; children: React.ReactNode }) {
    return (
        <div className="min-h-screen" style={{ background: 'var(--color-warm-50)', fontFamily: 'var(--font-sans)' }}>
            <header className="sticky top-0 z-50 px-6 py-4" style={{ background: 'rgba(250,248,245,0.9)', backdropFilter: 'blur(12px)', borderBottom: '1px solid var(--color-warm-200)' }}>
                <div className="max-w-3xl mx-auto flex items-center justify-between">
                    <Link href="/login" className="flex items-center gap-3" style={{ textDecoration: 'none' }}>
                        <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: 'var(--color-forest-700)' }}>
                            <BrandMark logoUrl={logoUrl} size={18} />
                        </div>
                        <span className="font-semibold" style={{ fontFamily: 'var(--font-display)', fontSize: '1.15rem', color: 'var(--color-forest-700)' }}>{clinicName}</span>
                    </Link>
                    <Link href="/login" className="text-sm flex items-center gap-1.5" style={{ color: 'var(--color-forest-700)', textDecoration: 'none' }}>
                        <ArrowLeft className="w-4 h-4" /> Back
                    </Link>
                </div>
            </header>
            <main className="max-w-3xl mx-auto px-6 py-12">
                <h1 className="text-4xl font-semibold mb-2" style={{ fontFamily: 'var(--font-display)', color: 'var(--color-forest-700)' }}>{title}</h1>
                <p className="text-sm mb-10" style={{ color: 'rgba(44,44,44,0.5)' }}>Last updated: {updated}</p>
                <div className="legal-prose space-y-6 text-[0.95rem] leading-relaxed" style={{ color: 'rgba(44,44,44,0.85)' }}>
                    {children}
                </div>
            </main>
            <footer className="text-center text-xs pb-10" style={{ color: 'rgba(44,44,44,0.4)' }}>
                {clinicName} · Powered by {PRODUCT_NAME}
            </footer>
        </div>
    )
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <section>
            <h2 className="text-xl font-semibold mb-2" style={{ fontFamily: 'var(--font-display)', color: 'var(--color-forest-700)' }}>{title}</h2>
            <div className="space-y-3">{children}</div>
        </section>
    )
}
