'use client'
import Link from 'next/link'
import { ChevronRight, Home } from 'lucide-react'

interface BreadcrumbItem {
    label: string
    href?: string
}

interface BreadcrumbProps {
    items: BreadcrumbItem[]
}

export function Breadcrumb({ items }: BreadcrumbProps) {
    return (
        <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 text-sm mb-5"
            style={{ fontFamily: 'var(--font-sans)' }}
        >
            <span
                className="flex items-center gap-1"
                style={{ color: 'rgba(44,44,44,0.4)', textDecoration: 'none' }}
                onMouseEnter={e => (e.currentTarget.style.color = 'var(--color-forest-600)')}
                onMouseLeave={e => (e.currentTarget.style.color = 'rgba(44,44,44,0.4)')}
            >
                <Link
                    href="/doctor/dashboard"
                    className="flex items-center gap-1"
                    style={{ color: 'inherit', textDecoration: 'none' }}
                >
                    <Home className="w-3.5 h-3.5" />
                </Link>
            </span>
            {items.map((item, i) => (
                <span key={i} className="flex items-center gap-1.5">
                    <ChevronRight className="w-3 h-3" style={{ color: 'rgba(44,44,44,0.25)' }} />
                    {item.href && i < items.length - 1 ? (
                        <span
                            className="transition-colors"
                            style={{ color: 'rgba(44,44,44,0.5)', textDecoration: 'none' }}
                            onMouseEnter={e => (e.currentTarget.style.color = 'var(--color-forest-600)')}
                            onMouseLeave={e => (e.currentTarget.style.color = 'rgba(44,44,44,0.5)')}
                        >
                            <Link
                                href={item.href}
                                style={{ color: 'inherit', textDecoration: 'none' }}
                            >
                                {item.label}
                            </Link>
                        </span>
                    ) : (
                        <span style={{ color: i === items.length - 1 ? 'var(--color-forest-700)' : 'rgba(44,44,44,0.5)', fontWeight: i === items.length - 1 ? 500 : 400 }}>
                            {item.label}
                        </span>
                    )}
                </span>
            ))}
        </nav>
    )
}
