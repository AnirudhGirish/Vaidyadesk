import { PageHeader } from '@/components/ui/PageHeader'
import StockClient from './StockClient'

async function fetchSession() {
    try {
        const { cookies } = await import('next/headers')
        const cookieStore = await cookies()
        const cookieHeader = cookieStore.getAll().map(c => `${c.name}=${c.value}`).join('; ')
        const base = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
        const res = await fetch(`${base}/api/auth/session`, { headers: { Cookie: cookieHeader }, cache: 'no-store' })
        if (!res.ok) return null
        const json = await res.json()
        return json.success ? json.data : null
    } catch { return null }
}

async function fetchStock() {
    try {
        const { cookies } = await import('next/headers')
        const cookieStore = await cookies()
        const cookieHeader = cookieStore.getAll().map(c => `${c.name}=${c.value}`).join('; ')
        const base = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
        const res = await fetch(`${base}/api/stock`, { headers: { Cookie: cookieHeader }, cache: 'no-store' })
        if (!res.ok) return []
        const json = await res.json()
        return json.data ?? []
    } catch { return [] }
}

export default async function StockPage() {
    const [session, items] = await Promise.all([
        fetchSession(),
        fetchStock(),
    ])

    return (
        <div className="animate-fade-in">
            <PageHeader
                title="Stock Management"
                subtitle={`${items.length} tracked items`}
            />
            <StockClient items={items} role={session?.role ?? 'frontdesk'} />
        </div>
    )
}
