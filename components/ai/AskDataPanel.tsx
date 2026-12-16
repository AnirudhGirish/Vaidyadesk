'use client'
import { useState } from 'react'
import { Sparkles, Send, Loader2 } from 'lucide-react'
import { useAIEnabled } from './useAIStatus'

interface AskResult {
    supported: boolean
    answer: string
    examples?: string[]
    query?: { tool: string; period?: { from: string; to: string }; group_by: string; description: string }
    rows?: Array<Record<string, string | number>>
    totals?: Record<string, number>
}

const SUGGESTIONS = [
    'How much did we collect this month by payment mode?',
    'Which therapies were most popular in the last 90 days?',
    'How many new patients each week since April?',
    'How much is outstanding and how old are the dues?',
]

const fmt = (v: string | number) =>
    typeof v === 'number' ? new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(v) : v

/** "Ask your data": plain-language questions answered from fixed clinic reports. */
export function AskDataPanel() {
    const enabled = useAIEnabled()
    const [question, setQuestion] = useState('')
    const [loading, setLoading] = useState(false)
    const [result, setResult] = useState<AskResult | null>(null)
    const [error, setError] = useState('')

    if (!enabled) return null

    const ask = async (q: string) => {
        const text = q.trim()
        if (text.length < 3) return
        setQuestion(text)
        setLoading(true)
        setError('')
        try {
            const r = await fetch('/api/ai/ask', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ question: text }),
            })
            const j = await r.json()
            if (!r.ok || !j.success) { setError(j.error?.message ?? 'Could not answer'); setResult(null); return }
            setResult(j.data)
        } catch {
            setError('Network error')
        } finally {
            setLoading(false)
        }
    }

    const columns = result?.rows?.length ? Object.keys(result.rows[0]) : []

    return (
        <div className="card p-6 mb-6">
            <div className="flex items-center gap-2 mb-3">
                <Sparkles className="w-4 h-4" style={{ color: 'var(--color-gold-500)' }} />
                <h3 className="font-semibold text-sm">Ask about your clinic</h3>
            </div>
            <form onSubmit={e => { e.preventDefault(); ask(question) }} className="flex gap-2">
                <input
                    className="input-base flex-1"
                    placeholder="e.g. How much did we collect last month?"
                    value={question}
                    maxLength={300}
                    onChange={e => setQuestion(e.target.value)}
                    aria-label="Question about clinic data"
                />
                <button type="submit" className="btn-primary flex items-center gap-1.5" disabled={loading}>
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Ask
                </button>
            </form>
            {!result && !loading && (
                <div className="flex flex-wrap gap-2 mt-3">
                    {SUGGESTIONS.map(s => (
                        <button key={s} type="button" onClick={() => ask(s)} className="text-xs px-3 py-1.5 rounded-full"
                            style={{ background: 'var(--color-warm-100)', border: '1px solid var(--color-warm-200)', cursor: 'pointer' }}>
                            {s}
                        </button>
                    ))}
                </div>
            )}

            {error && <p className="text-sm mt-3" style={{ color: '#B91C1C' }}>{error}</p>}

            {result && (
                <div className="mt-4 space-y-3">
                    <p className="text-sm leading-relaxed">{result.answer}</p>
                    {!result.supported && result.examples && (
                        <ul className="text-xs list-disc pl-5" style={{ color: 'rgba(44,44,44,0.6)' }}>
                            {result.examples.map(e => <li key={e}>{e}</li>)}
                        </ul>
                    )}
                    {result.supported && columns.length > 0 && (
                        <div className="overflow-x-auto max-h-72">
                            <table className="w-full text-xs" style={{ borderCollapse: 'collapse' }}>
                                <thead>
                                    <tr style={{ borderBottom: '1px solid var(--color-warm-200)' }}>
                                        {columns.map(c => <th key={c} className="text-left py-1.5 pr-3 font-semibold capitalize" style={{ color: 'rgba(44,44,44,0.55)' }}>{c.replace(/_/g, ' ')}</th>)}
                                    </tr>
                                </thead>
                                <tbody>
                                    {result.rows!.map((row, i) => (
                                        <tr key={i} style={{ borderBottom: '1px solid var(--color-warm-100)' }}>
                                            {columns.map(c => <td key={c} className="py-1.5 pr-3" style={{ fontFamily: typeof row[c] === 'number' ? 'var(--font-mono)' : undefined }}>{fmt(row[c] ?? '')}</td>)}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                    {result.query && (
                        <p className="text-xs" style={{ color: 'rgba(44,44,44,0.45)' }}>
                            Source: {result.query.description}
                            {result.query.period ? ` · ${result.query.period.from} to ${result.query.period.to}` : ''}. AI-written summary of these figures.
                        </p>
                    )}
                </div>
            )}
        </div>
    )
}
