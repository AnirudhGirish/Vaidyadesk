import Link from 'next/link'
import { MapPin } from 'lucide-react'

export default function AppNotFound() {
    return (
        <div className="flex flex-col items-center justify-center min-h-[70vh] gap-6 text-center px-4 animate-fade-in">
            <div
                className="w-16 h-16 rounded-full flex items-center justify-center"
                style={{ background: 'var(--color-warm-100)' }}
            >
                <MapPin className="w-8 h-8" style={{ color: 'var(--color-gold-500)' }} />
            </div>
            <div>
                <p
                    className="text-6xl font-semibold mb-3"
                    style={{ fontFamily: 'var(--font-display)', color: 'rgba(26,61,43,0.12)' }}
                >
                    404
                </p>
                <h2
                    className="text-2xl font-semibold mb-2"
                    style={{ fontFamily: 'var(--font-display)', color: 'var(--color-forest-700)' }}
                >
                    Page Not Found
                </h2>
                <p
                    className="text-sm max-w-xs mx-auto"
                    style={{ color: 'rgba(44,44,44,0.55)', fontFamily: 'var(--font-sans)' }}
                >
                    The page you&apos;re looking for doesn&apos;t exist or may have been moved.
                </p>
            </div>
            <Link
                href="/auth/redirect"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium transition-colors"
                style={{
                    background: 'var(--color-forest-700)',
                    color: 'white',
                    textDecoration: 'none',
                }}
            >
                Go to Dashboard
            </Link>
        </div>
    )
}
