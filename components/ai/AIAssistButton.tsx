'use client'
import { useState } from 'react'
import { Sparkles, Check, X, RotateCcw } from 'lucide-react'
import { useAIEnabled } from './useAIStatus'

type AIMode =
    | 'chief_complaint'
    | 'symptoms'
    | 'doctor_notes'
    | 'prescription_instructions'
    | 'diet_advice'
    | 'lifestyle_advice'
    | 'treatment_plan'

interface AIAssistButtonProps {
    value: string
    mode: AIMode
    onAccept: (enhanced: string) => void
    context?: {
        patient_age?: number
        patient_id?: string
        patient_gender?: string
        prakriti?: string
    }
    className?: string
}

export function AIAssistButton({ value, mode, onAccept, context, className }: AIAssistButtonProps) {
    const aiEnabled = useAIEnabled()
    const [state, setState] = useState<'idle' | 'loading' | 'preview'>('idle')
    const [enhanced, setEnhanced] = useState('')
    const [error, setError] = useState('')

    const handleEnhance = async () => {
        if (!value.trim() || value.trim().length < 3) {
            setError('Write something first')
            setTimeout(() => setError(''), 2000)
            return
        }

        setState('loading')
        setError('')

        const controller = new AbortController()
        const timeoutId = setTimeout(() => controller.abort(), 15000)

        try {
            const response = await fetch('/api/ai/enhance', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text: value, mode, context }),
                signal: controller.signal,
            })

            clearTimeout(timeoutId)
            const data = await response.json()

            if (!data.success) {
                setError(data.error?.message ?? 'AI unavailable — try again')
                setState('idle')
                return
            }

            setEnhanced(data.data.enhanced)
            setState('preview')
        } catch (err) {
            clearTimeout(timeoutId)
            if (err instanceof Error && err.name === 'AbortError') {
                setError('Request timed out — try again')
            } else {
                setError('Connection error')
            }
            setState('idle')
        }
    }

    const handleAccept = () => {
        onAccept(enhanced)
        setState('idle')
        setEnhanced('')
    }

    const handleDiscard = () => {
        setState('idle')
        setEnhanced('')
    }

    if (state === 'preview') {
        return (
            <div
                className="mt-2 rounded-xl p-4 animate-slide-up"
                style={{
                    background: 'rgba(184,146,42,0.04)',
                    border: '1px solid rgba(184,146,42,0.2)',
                }}
            >
                <div className="flex items-center gap-2 mb-3">
                    <Sparkles className="w-4 h-4" style={{ color: 'var(--color-gold-500)' }} />
                    <span
                        className="text-xs font-medium uppercase tracking-wider"
                        style={{ color: 'var(--color-gold-600)', fontFamily: 'var(--font-sans)' }}
                    >
                        AI Enhanced
                    </span>
                </div>
                <p
                    className="text-sm leading-relaxed whitespace-pre-wrap"
                    style={{ color: 'var(--color-charcoal)', fontFamily: 'var(--font-sans)' }}
                >
                    {enhanced}
                </p>
                <div className="flex items-center gap-2 mt-4">
                    <button
                        onClick={handleAccept}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
                        style={{
                            background: 'var(--color-forest-700)',
                            color: 'white',
                            border: 'none',
                            cursor: 'pointer',
                            fontFamily: 'var(--font-sans)',
                        }}
                    >
                        <Check className="w-3.5 h-3.5" />
                        Use This
                    </button>
                    <button
                        onClick={handleDiscard}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
                        style={{
                            border: '1px solid var(--color-warm-300)',
                            color: 'rgba(44,44,44,0.6)',
                            background: 'transparent',
                            cursor: 'pointer',
                            fontFamily: 'var(--font-sans)',
                        }}
                    >
                        <X className="w-3.5 h-3.5" />
                        Discard
                    </button>
                    <button
                        onClick={handleEnhance}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ml-auto"
                        style={{
                            border: '1px solid var(--color-warm-300)',
                            color: 'rgba(44,44,44,0.6)',
                            background: 'transparent',
                            cursor: 'pointer',
                            fontFamily: 'var(--font-sans)',
                        }}
                    >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Regenerate
                    </button>
                </div>
            </div>
        )
    }

    if (!aiEnabled) return null

    return (
        <div className={`flex items-center gap-2 ${className ?? ''}`}>
            <button
                onClick={handleEnhance}
                disabled={state === 'loading'}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all"
                style={{
                    border: '1px solid rgba(184,146,42,0.4)',
                    color: 'var(--color-gold-600)',
                    background: 'transparent',
                    cursor: state === 'loading' ? 'wait' : 'pointer',
                    fontFamily: 'var(--font-sans)',
                    opacity: state === 'loading' ? 0.6 : 1,
                    animation: state === 'loading' ? 'pulse 1.5s ease-in-out infinite' : 'none',
                }}
            >
                <Sparkles className="w-3.5 h-3.5" />
                {state === 'loading' ? 'Enhancing…' : 'AI Enhance'}
            </button>
            {error && (
                <span className="text-xs" style={{ color: '#C0392B', fontFamily: 'var(--font-sans)' }}>
                    {error}
                </span>
            )}
        </div>
    )
}
