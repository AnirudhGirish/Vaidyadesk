'use client'

import { AlertTriangle, RefreshCcw } from 'lucide-react'

export default function RootError({
    error,
    reset,
}: {
    error: Error & { digest?: string }
    reset: () => void
}) {
    return (
        <html lang="en">
            <body style={{
                fontFamily: "'DM Sans', system-ui, sans-serif",
                background: '#FAF8F5',
                color: '#2c2c2c',
                WebkitFontSmoothing: 'antialiased',
                minHeight: '100vh',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 24,
                margin: 0,
            }}>
                <div style={{ textAlign: 'center', maxWidth: 420 }}>
                    <div style={{
                        width: 64, height: 64, borderRadius: '50%',
                        background: '#FFF8E1', border: '1px solid #F0D68A',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        margin: '0 auto 24px',
                    }}>
                        <AlertTriangle style={{ width: 32, height: 32, color: '#B8922A' }} />
                    </div>
                    <h1 style={{
                        fontFamily: "'Cormorant Garamond', Georgia, serif",
                        fontSize: '1.8rem', fontWeight: 600, color: '#1A3D2B',
                        margin: '0 0 8px',
                    }}>
                        Something went wrong
                    </h1>
                    <p style={{ fontSize: '0.9rem', color: 'rgba(44,44,44,0.55)', marginBottom: 32 }}>
                        {error.digest
                            ? `An unexpected error occurred (${error.digest})`
                            : 'An unexpected error occurred. Please refresh and try again.'}
                    </p>
                    <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
                        <button
                            onClick={reset}
                            style={{
                                display: 'inline-flex', alignItems: 'center', gap: 8,
                                padding: '10px 20px', borderRadius: 8,
                                background: '#1A3D2B', color: 'white', border: 'none',
                                fontSize: '0.875rem', fontWeight: 500, cursor: 'pointer',
                            }}
                        >
                            <RefreshCcw style={{ width: 16, height: 16 }} />
                            Try Again
                        </button>
                        <a
                            href="/login"
                            style={{
                                display: 'inline-flex', alignItems: 'center', gap: 8,
                                padding: '10px 20px', borderRadius: 8,
                                background: 'white', color: '#2c2c2c',
                                border: '1px solid #DDD5C8',
                                fontSize: '0.875rem', fontWeight: 500, textDecoration: 'none',
                            }}
                        >
                            Back to Login
                        </a>
                    </div>
                </div>
            </body>
        </html>
    )
}
