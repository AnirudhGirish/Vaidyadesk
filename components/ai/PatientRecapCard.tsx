'use client'
import { useState } from 'react'
import { Sparkles, AlertTriangle, Loader2, ChevronDown, ChevronUp } from 'lucide-react'
import { useAIEnabled } from './useAIStatus'

interface Recap {
    summary: string
    key_conditions: string[]
    current_medicines: string[]
    alerts: string[]
    treatment_progress: string
    follow_up_points: string[]
}

function List({ title, items }: { title: string; items: string[] }) {
    if (!items?.length) return null
    return (
        <div>
            <p className="text-xs font-semibold uppercase tracking-wider mb-1" style={{ color: 'rgba(44,44,44,0.5)' }}>{title}</p>
            <ul className="list-disc pl-5 text-sm space-y-0.5">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
        </div>
    )
}

/** Doctor-facing AI summary of a patient's history, generated on request. */
export function PatientRecapCard({ patientId }: { patientId: string }) {
    const enabled = useAIEnabled()
    const [state, setState] = useState<'idle' | 'loading' | 'done' | 'empty' | 'error'>('idle')
    const [recap, setRecap] = useState<Recap | null>(null)
    const [message, setMessage] = useState('')
    const [open, setOpen] = useState(true)

    if (!enabled) return null

    const load = async () => {
        setState('loading')
        try {
            const r = await fetch('/api/ai/recap', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ patient_id: patientId }),
            })
            const j = await r.json()
            if (!r.ok || !j.success) { setMessage(j.error?.message ?? 'Could not generate recap'); setState('error'); return }
            if (j.data.empty) { setMessage(j.data.message); setState('empty'); return }
            setRecap(j.data.recap)
            setState('done')
            setOpen(true)
        } catch {
            setMessage('Network error')
            setState('error')
        }
    }

    return (
        <div className="card p-5 mb-4 no-print" style={{ borderLeft: '4px solid var(--color-gold-500)' }}>
            <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4" style={{ color: 'var(--color-gold-500)' }} />
                    <p className="text-sm font-semibold">Patient history recap</p>
                </div>
                {state === 'done' ? (
                    <button onClick={() => setOpen(o => !o)} className="text-xs flex items-center gap-1" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(44,44,44,0.6)' }}>
                        {open ? <>Hide <ChevronUp className="w-3.5 h-3.5" /></> : <>Show <ChevronDown className="w-3.5 h-3.5" /></>}
                    </button>
                ) : (
                    <button onClick={load} disabled={state === 'loading'} className="btn-secondary !px-3 !py-1.5 !text-xs flex items-center gap-1.5">
                        {state === 'loading' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                        {state === 'loading' ? 'Reading history…' : 'Summarise history'}
                    </button>
                )}
            </div>

            {(state === 'empty' || state === 'error') && (
                <p className="text-sm mt-3" style={{ color: state === 'error' ? '#B91C1C' : 'rgba(44,44,44,0.6)' }}>{message}</p>
            )}

            {state === 'done' && recap && open && (
                <div className="mt-4 space-y-3">
                    {recap.alerts?.length > 0 && (
                        <div className="flex gap-2 px-3 py-2 rounded-lg text-sm" style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#991B1B' }}>
                            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                            <span>{recap.alerts.join(' · ')}</span>
                        </div>
                    )}
                    <p className="text-sm leading-relaxed">{recap.summary}</p>
                    <div className="grid md:grid-cols-2 gap-3">
                        <List title="Key conditions" items={recap.key_conditions} />
                        <List title="Recent medicines" items={recap.current_medicines} />
                    </div>
                    {recap.treatment_progress && (
                        <p className="text-sm"><span className="font-medium">Treatment progress: </span>{recap.treatment_progress}</p>
                    )}
                    <List title="Check today" items={recap.follow_up_points} />
                    <p className="text-xs" style={{ color: 'rgba(44,44,44,0.45)' }}>
                        AI-generated from this patient&apos;s records. Verify before relying on it.
                    </p>
                </div>
            )}
        </div>
    )
}
