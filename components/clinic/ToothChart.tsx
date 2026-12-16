'use client'

import { useState } from 'react'
import { X } from 'lucide-react'
import type { DentalChart, ToothStatus } from '@/types/database'
import { TOOTH_STATUS } from '@/lib/clinic/dental'

/** FDI numbering, drawn as the dentist sees the patient (patient's right on the left). */
const UPPER = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28]
const LOWER = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38]

interface Props {
    value: DentalChart
    onChange?: (next: DentalChart) => void
}

/** Tooth chart. Read-only when no onChange is given. */
export function ToothChart({ value, onChange }: Props) {
    const [selected, setSelected] = useState<number | null>(null)
    const editable = !!onChange
    const current = selected ? value[String(selected)] : undefined

    const setTooth = (tooth: number, entry: DentalChart[string] | null) => {
        if (!onChange) return
        const next = { ...value }
        if (entry) next[String(tooth)] = entry
        else delete next[String(tooth)]
        onChange(next)
    }

    const row = (teeth: number[], jaw: 'upper' | 'lower') => (
        <div className="grid gap-1" style={{ gridTemplateColumns: 'repeat(16, minmax(0, 1fr))' }}>
            {teeth.map((t, i) => {
                const entry = value[String(t)]
                const st = entry ? TOOTH_STATUS[entry.status] : null
                const isSel = selected === t
                return (
                    <button
                        key={t}
                        type="button"
                        disabled={!editable && !entry}
                        onClick={() => setSelected(isSel ? null : t)}
                        aria-label={`Tooth ${t}${st ? `: ${st.label}` : ''}`}
                        aria-pressed={isSel}
                        title={entry?.note ? `${t} · ${st?.label}: ${entry.note}` : `${t}${st ? ` · ${st.label}` : ''}`}
                        className="flex flex-col items-center justify-center rounded-md text-[10px] font-semibold"
                        style={{
                            height: 40,
                            marginLeft: i === 8 ? 6 : 0,
                            background: st?.bg ?? 'white',
                            color: st?.fg ?? 'rgba(44,44,44,0.6)',
                            border: `1.5px solid ${isSel ? 'var(--color-forest-700)' : st ? st.fg + '55' : 'var(--color-warm-300)'}`,
                            textDecoration: entry?.status === 'missing' ? 'line-through' : 'none',
                            cursor: editable || entry ? 'pointer' : 'default',
                            borderRadius: jaw === 'upper' ? '6px 6px 12px 12px' : '12px 12px 6px 6px',
                        }}
                    >
                        {t}
                    </button>
                )
            })}
        </div>
    )

    return (
        <div className="space-y-3">
            <div className="overflow-x-auto">
                <div className="min-w-[560px] space-y-2">
                    <p className="text-[10px] uppercase tracking-widest text-center" style={{ color: 'rgba(44,44,44,0.4)' }}>Upper · patient&apos;s right ← → patient&apos;s left</p>
                    {row(UPPER, 'upper')}
                    <div className="h-px" style={{ background: 'var(--color-warm-200)' }} />
                    {row(LOWER, 'lower')}
                </div>
            </div>

            {selected !== null && (editable || current) && (
                <div className="rounded-xl p-4 space-y-3" style={{ background: 'var(--color-warm-50)', border: '1px solid var(--color-warm-200)' }}>
                    <div className="flex items-center justify-between">
                        <p className="text-sm font-semibold">Tooth {selected}</p>
                        <button type="button" onClick={() => setSelected(null)} aria-label="Close" style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                    {editable ? (
                        <>
                            <div className="flex flex-wrap gap-1.5">
                                {(Object.keys(TOOTH_STATUS) as ToothStatus[]).map(s => {
                                    const on = current?.status === s
                                    return (
                                        <button key={s} type="button" aria-pressed={on}
                                            onClick={() => setTooth(selected, on ? null : { status: s, note: current?.note })}
                                            className="px-2.5 py-1 rounded-full text-xs font-medium"
                                            style={{ background: on ? TOOTH_STATUS[s].fg : TOOTH_STATUS[s].bg, color: on ? 'white' : TOOTH_STATUS[s].fg, border: 'none', cursor: 'pointer' }}>
                                            {TOOTH_STATUS[s].label}
                                        </button>
                                    )
                                })}
                            </div>
                            {current && (
                                <input className="input-base text-sm" placeholder="Note (optional), e.g. MOD composite 2025"
                                    maxLength={200} value={current.note ?? ''}
                                    onChange={e => setTooth(selected, { status: current.status, note: e.target.value || undefined })} />
                            )}
                            <p className="text-xs" style={{ color: 'rgba(44,44,44,0.5)' }}>Click a status again to clear it.</p>
                        </>
                    ) : current ? (
                        <p className="text-sm"><b style={{ color: TOOTH_STATUS[current.status].fg }}>{TOOTH_STATUS[current.status].label}</b>{current.note ? ` — ${current.note}` : ''}</p>
                    ) : null}
                </div>
            )}

            <div className="flex flex-wrap gap-x-3 gap-y-1">
                {(Object.keys(TOOTH_STATUS) as ToothStatus[]).map(s => (
                    <span key={s} className="flex items-center gap-1 text-[11px]" style={{ color: 'rgba(44,44,44,0.6)' }}>
                        <span className="w-2.5 h-2.5 rounded-sm" style={{ background: TOOTH_STATUS[s].bg, border: `1px solid ${TOOTH_STATUS[s].fg}55` }} />
                        {TOOTH_STATUS[s].label}
                    </span>
                ))}
            </div>
        </div>
    )
}
