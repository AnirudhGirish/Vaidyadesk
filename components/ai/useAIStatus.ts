'use client'
import { useEffect, useState } from 'react'

let cached: Promise<boolean> | null = null

/** True when the clinic has AI switched on (fetched once per page load). */
export function useAIEnabled(): boolean {
    const [enabled, setEnabled] = useState(false)
    useEffect(() => {
        cached ??= fetch('/api/ai/status')
            .then(r => r.json())
            .then(j => Boolean(j.success && j.data?.enabled))
            .catch(() => false)
        let alive = true
        cached.then(v => { if (alive) setEnabled(v) })
        return () => { alive = false }
    }, [])
    return enabled
}
