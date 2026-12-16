'use client'
import { useState, useEffect, useRef } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Plus, Trash2, Search, X, Info } from 'lucide-react'
import { AutoResizeTextarea } from '@/components/ui/AutoResizeTextarea'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Badge } from '@/components/ui/Badge'
import { useToast } from '@/components/ui/Toast'
import { computeBill } from '@/lib/billing/calc'

interface CatalogueItem {
    id: string
    name: string
    category: string
    item_type: 'service' | 'medicine'
    base_price: number
    unit: string
    gst_applicable: boolean
    gst_rate: number
    current_stock?: number
    low_stock_threshold?: number
    track_stock?: boolean
    is_package?: boolean
    package_days?: number | null
}

interface BillLine {
    item_id: string
    item_type: 'service' | 'medicine'
    name: string
    category: string
    unit: string
    quantity: number
    unit_price: number
    gst_applicable: boolean
    gst_rate: number
    is_package?: boolean
    // prescription matching
    rx_source?: 'linked' | 'name' | 'ai'
    rx_prescribed?: string
    // stock
    current_stock?: number
    track_stock?: boolean
    // computed
    line_subtotal: number
    gst_amount: number
    line_total: number
}

interface PatientResult {
    id: string; full_name: string; uhid: string; phone: string
}

function calcLine(qty: number, unitPrice: number, gstApplicable: boolean, gstRate: number) {
    const line_subtotal = parseFloat((qty * unitPrice).toFixed(2))
    const gst_amount = gstApplicable ? parseFloat(((line_subtotal * gstRate) / 100).toFixed(2)) : 0
    return { line_subtotal, gst_amount, line_total: parseFloat((line_subtotal + gst_amount).toFixed(2)) }
}

const PAYMENT_MODES = ['cash', 'upi', 'card', 'netbanking', 'cheque']

function lineFromCatalogue(item: CatalogueItem): BillLine {
    return {
        item_id: item.id,
        item_type: item.item_type,
        name: item.name,
        category: item.category,
        unit: item.unit,
        quantity: 1,
        unit_price: item.base_price,
        gst_applicable: item.gst_applicable,
        gst_rate: item.gst_rate,
        is_package: item.is_package,
        current_stock: item.current_stock,
        track_stock: item.track_stock,
        ...calcLine(1, item.base_price, item.gst_applicable, item.gst_rate),
    }
}

export default function NewBillPage() {
    const router = useRouter()
    const sp = useSearchParams()
    const { toast } = useToast()

    const [step, setStep] = useState<1 | 2 | 3>(1)
    const [patient, setPatient] = useState<PatientResult | null>(null)
    const [patientSearch, setPatientSearch] = useState('')
    const [patientResults, setPatientResults] = useState<PatientResult[]>([])
    const [loadingPatient, setLoadingPatient] = useState(false)

    const [catalogue, setCatalogue] = useState<CatalogueItem[]>([])
    const [catSearch, setCatSearch] = useState('')
    const [catLoading, setCatLoading] = useState(false)
    const [showCatDropdown, setShowCatDropdown] = useState(false)
    const catRef = useRef<HTMLDivElement>(null)
    const [lines, setLines] = useState<BillLine[]>([])
    const [discountType, setDiscountType] = useState<'none' | 'flat' | 'percentage'>('none')
    const [discountValue, setDiscountValue] = useState(0)
    const [notes, setNotes] = useState('')

    const [paymentMode, setPaymentMode] = useState('cash')
    const [amountPaid, setAmountPaid] = useState<string>('')
    const [paymentError, setPaymentError] = useState<string>('')
    const [submitting, setSubmitting] = useState(false)
    const [prescriptionPreloaded, setPrescriptionPreloaded] = useState(false)
    const [rxUnmatched, setRxUnmatched] = useState<string[]>([])
    const [rxAiUsed, setRxAiUsed] = useState(false)
    const [isDoctor, setIsDoctor] = useState(false)
    const [maxFrontdeskDiscount, setMaxFrontdeskDiscount] = useState<number | null>(null)
    const visitId = sp.get('visit_id')

    // Role decides whether rates can be overridden; settings give the discount cap.
    useEffect(() => {
        fetch('/api/auth/session').then(r => r.json()).then(j => {
            if (j.success) setIsDoctor(j.data.role === 'doctor')
        }).catch(() => {})
        fetch('/api/settings').then(r => r.json()).then(j => {
            if (j.success) setMaxFrontdeskDiscount(Number(j.data.max_frontdesk_discount ?? 0))
        }).catch(() => {})
    }, [])

    // Pre-fill patient from URL
    useEffect(() => {
        const pid = sp.get('patient_id')
        if (pid) {
            fetch(`/api/patients/${pid}`)
                .then(r => r.json())
                .then(j => { if (j.success) setPatient(j.data) })
        }
    }, [sp])

    // Pre-populate medicines from visit prescription
    useEffect(() => {
        if (!visitId) return

        const loadPrescription = async () => {
            try {
                const res = await fetch(`/api/visits/${visitId}/prescription`)
                if (!res.ok) return
                const data = await res.json()
                if (!data.success || !data.data) return

                if (!(data.data.medicines ?? []).length) return

                // Match prescription lines to the catalogue (direct links, exact names, then AI if enabled).
                const mr = await fetch('/api/ai/rx-match', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ visit_id: visitId }),
                })
                const mj = await mr.json()
                if (!mj.success) return
                const suggestions: Array<{
                    prescribed: string; catalogue_id: string | null; suggested_quantity: number | null
                    source: 'linked' | 'name' | 'ai' | 'none'
                }> = mj.data.suggestions ?? []

                const ids = [...new Set(suggestions.map(x => x.catalogue_id).filter((x): x is string => !!x))]
                let catalogueById = new Map<string, CatalogueItem>()
                if (ids.length > 0) {
                    const cr = await fetch(`/api/catalogue?ids=${ids.join(',')}&per_page=100`)
                    const cj = await cr.json()
                    if (cj.success) catalogueById = new Map((cj.data as CatalogueItem[]).map(i => [i.id, i]))
                }

                const matched: BillLine[] = []
                const unmatched: string[] = []
                for (const sug of suggestions) {
                    const item = sug.catalogue_id ? catalogueById.get(sug.catalogue_id) : undefined
                    if (!item || sug.source === 'none') { unmatched.push(sug.prescribed); continue }
                    const qty = sug.suggested_quantity ?? 1
                    matched.push({
                        ...lineFromCatalogue(item),
                        quantity: qty,
                        ...calcLine(qty, item.base_price, item.gst_applicable, item.gst_rate),
                        rx_source: sug.source,
                        rx_prescribed: sug.prescribed,
                    })
                }
                if (matched.length) setLines(prev => [...prev, ...matched])
                setRxUnmatched(unmatched)
                setRxAiUsed(Boolean(mj.data.ai_used))
                setPrescriptionPreloaded(true)
            } catch {
                // Silent fail — prescription pre-population is optional
            }
        }

        loadPrescription()
    }, [visitId])

    // Close cat dropdown on outside click
    useEffect(() => {
        function handler(e: MouseEvent) {
            if (catRef.current && !catRef.current.contains(e.target as Node)) setShowCatDropdown(false)
        }
        document.addEventListener('mousedown', handler)
        return () => document.removeEventListener('mousedown', handler)
    }, [])

    // Search patients
    useEffect(() => {
        if (patientSearch.length < 2) return
        const t = setTimeout(async () => {
            setLoadingPatient(true)
            const r = await fetch(`/api/patients?search=${encodeURIComponent(patientSearch)}&per_page=5`)
            const j = await r.json()
            setPatientResults(j.data ?? [])
            setLoadingPatient(false)
        }, 300)
        return () => clearTimeout(t)
    }, [patientSearch])

    // Search catalogue
    useEffect(() => {
        if (catSearch.length < 1) return
        const t = setTimeout(async () => {
            setCatLoading(true)
            const r = await fetch(`/api/catalogue?search=${encodeURIComponent(catSearch)}&per_page=10`)
            const j = await r.json()
            setCatalogue(j.data ?? [])
            setCatLoading(false)
            setShowCatDropdown(true)
        }, 300)
        return () => clearTimeout(t)
    }, [catSearch])

    const addLine = (item: CatalogueItem) => {
        setLines(prev => [...prev, lineFromCatalogue(item)])
        setCatSearch('')
        setCatalogue([])
        setShowCatDropdown(false)
    }

    const updateLine = (idx: number, field: 'quantity' | 'unit_price', val: number) => {
        setLines(prev => prev.map((l, i) => {
            if (i !== idx) return l
            const q = field === 'quantity' ? val : l.quantity
            const p = field === 'unit_price' ? val : l.unit_price
            return { ...l, [field]: val, ...calcLine(q, p, l.gst_applicable, l.gst_rate) }
        }))
    }

    const removeLine = (idx: number) => setLines(prev => prev.filter((_, i) => i !== idx))

    // Same calculator the server uses, so the preview always matches the saved bill.
    const bill = computeBill(lines, discountType, discountValue)
    const subtotal = bill.subtotal
    const totalGst = bill.gst_amount
    const discountAmt = bill.discount_amount
    const grandTotal = bill.total_amount
    const discountOverCap = !isDoctor && maxFrontdeskDiscount !== null && discountAmt > 0
        && bill.discount_percent > maxFrontdeskDiscount + 1e-9

    const paymentStatus = () => {
        const paid = parseFloat(amountPaid) || 0
        if (paid <= 0) return 'due'
        if (paid >= grandTotal) return 'paid'
        return 'partial'
    }

    // Calculate minimum required payment based on item types
    const minInfo = (() => {
        let required = 0
        const breakdown: string[] = []
        for (const [i, l] of lines.entries()) {
            const itemTotal = bill.lines[i]?.line_total ?? 0
            let req = 0
            let label = ''
            if (l.item_type === 'medicine') {
                req = itemTotal
                label = 'medicine'
            } else if (l.is_package) {
                req = itemTotal * 0.5
                label = 'package (50%)'
            } else {
                req = itemTotal
                label = l.category || 'service'
            }
            const afterDiscount = Math.round(req * 100) / 100
            if (afterDiscount > 0) {
                breakdown.push(`${l.name}: ₹${afterDiscount.toFixed(0)} ${label}`)
            }
            required += afterDiscount
        }
        return { amount: required, breakdown }
    })()
    const minimumAfterDiscount = Math.min(minInfo.amount, grandTotal)

    const handleSubmit = async () => {
        if (!patient) { toast('error', 'Select a patient'); return }
        if (lines.length === 0) { toast('error', 'Add at least one item'); return }
        if (discountOverCap) { toast('error', `Front desk can give at most ${maxFrontdeskDiscount}% discount`); return }

        const paidAmt = parseFloat(amountPaid) || 0
        if (paidAmt < minimumAfterDiscount) {
            toast('error', `Minimum payment of ₹${minimumAfterDiscount.toFixed(2)} required`)
            return
        }

        setSubmitting(true)

        const body = {
            patient_id: patient.id,
            visit_id: visitId ?? undefined,
            items: lines.map(l => ({
                item_id: l.item_id,
                item_type: l.item_type,
                quantity: l.quantity,
                // Rates come from the catalogue; only the doctor may override them.
                ...(isDoctor ? { unit_price: l.unit_price } : {}),
            })),
            discount_type: discountType,
            discount_value: discountValue,
            notes: notes || undefined,
            initial_payments: paidAmt > 0 ? [{
                amount: paidAmt,
                payment_mode: paymentMode,
            }] : [],
        }

        const res = await fetch('/api/bills', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        })
        setSubmitting(false)

        if (res.ok) {
            const json = await res.json()
            toast('success', `Bill ${json.data.bill_number} created`)
            // Show stock warnings as amber toasts
            if (json.data.stockWarnings && Array.isArray(json.data.stockWarnings)) {
                json.data.stockWarnings.forEach((w: string) => toast('warning', w))
            }
            router.push(`/billing/${json.data.id}`)
        } else {
            const json = await res.json()
            toast('error', json.error?.message ?? 'Failed to create bill')
        }
    }

    const stepLabel = (n: number, label: string) => (
        <div className="flex items-center gap-2">
            <div
                className="w-7 h-7 rounded-full flex items-center justify-center text-sm font-semibold"
                style={{
                    background: step >= n ? 'var(--color-forest-700)' : 'var(--color-warm-200)',
                    color: step >= n ? 'white' : 'rgba(44,44,44,0.4)',
                }}
            >
                {n}
            </div>
            <span className="text-sm font-medium" style={{ color: step === n ? 'var(--color-charcoal)' : 'rgba(44,44,44,0.4)' }}>
                {label}
            </span>
        </div>
    )

    return (
        <div className="animate-fade-in max-w-4xl">
            {/* Header */}
            <div className="flex items-center gap-4 mb-8">
                <Link href="/billing" style={{ textDecoration: 'none' }}>
                    <Button variant="ghost" size="sm" icon={<ArrowLeft className="w-4 h-4" />}>Back</Button>
                </Link>
                <h1 className="text-3xl font-semibold" style={{ fontFamily: 'var(--font-display)', color: 'var(--color-forest-700)' }}>
                    Create Bill
                </h1>
            </div>

            {/* Step indicator */}
            <div className="flex items-center gap-4 mb-8">
                {stepLabel(1, 'Patient')}
                <div className="flex-1 h-px" style={{ background: 'var(--color-warm-200)' }} />
                {stepLabel(2, 'Items')}
                <div className="flex-1 h-px" style={{ background: 'var(--color-warm-200)' }} />
                {stepLabel(3, 'Payment')}
            </div>

            {/* Step 1 — Patient */}
            {step === 1 && (
                <div className="card p-8 animate-fade-in">
                    <h2 className="text-xl font-semibold mb-6" style={{ fontFamily: 'var(--font-display)', color: 'var(--color-forest-700)' }}>
                        Select Patient
                    </h2>
                    {patient ? (
                        <div className="space-y-4">
                            <div className="flex items-center justify-between p-4 rounded-xl" style={{ background: 'var(--color-forest-50)', border: '1px solid var(--color-forest-100)' }}>
                                <div>
                                    <p className="font-semibold">{patient.full_name}</p>
                                    <span className="uhid mt-1 inline-block">{patient.uhid}</span>
                                    <p className="text-sm mt-1" style={{ color: 'rgba(44,44,44,0.5)' }}>{patient.phone}</p>
                                </div>
                                <button onClick={() => setPatient(null)} className="text-sm" style={{ color: 'rgba(44,44,44,0.4)', background: 'none', border: 'none', cursor: 'pointer' }}>
                                    Change
                                </button>
                            </div>
                            <Button variant="gold" onClick={() => setStep(2)} className="w-full">
                                Continue to Items →
                            </Button>
                        </div>
                    ) : (
                        <div>
                            <div className="relative mb-4">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: 'rgba(44,44,44,0.4)' }} />
                                <input
                                    className="input-base pl-10"
                                    placeholder="Search patient by name, UHID or phone..."
                                    value={patientSearch}
                                    onChange={e => setPatientSearch(e.target.value)}
                                />
                            </div>
                            {patientSearch.length >= 2 && patientResults.length > 0 && (
                                <div className="rounded-xl overflow-hidden" style={{ border: '1px solid var(--color-warm-200)' }}>
                                    {patientResults.map((p, idx) => (
                                        <button
                                            key={p.id}
                                            onClick={() => { setPatient(p); setPatientSearch(''); setPatientResults([]) }}
                                            className="w-full text-left px-4 py-3 transition-colors"
                                            style={{ borderBottom: idx < patientResults.length - 1 ? '1px solid var(--color-warm-100)' : 'none', background: 'transparent', cursor: 'pointer' }}
                                            onMouseEnter={e => (e.currentTarget.style.background = 'var(--color-warm-50)')}
                                            onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                                        >
                                            <p className="font-medium text-sm">{p.full_name}</p>
                                            <p className="text-xs" style={{ color: 'rgba(44,44,44,0.5)' }}>{p.uhid} · {p.phone}</p>
                                        </button>
                                    ))}
                                </div>
                            )}
                            {patientSearch.length >= 2 && !loadingPatient && patientResults.length === 0 && (
                                <p className="text-sm text-center py-4" style={{ color: 'rgba(44,44,44,0.4)' }}>No patients found</p>
                            )}
                        </div>
                    )}
                </div>
            )}

            {/* Step 2 — Items */}
            {step === 2 && (
                <div className="space-y-6 animate-fade-in">
                    <div className="card p-4 flex items-center justify-between">
                        <div>
                            <p className="font-medium">{patient?.full_name}</p>
                            <span className="uhid">{patient?.uhid}</span>
                        </div>
                        <button onClick={() => setStep(1)} className="text-xs" style={{ color: 'rgba(44,44,44,0.4)', background: 'none', border: 'none', cursor: 'pointer' }}>Change</button>
                    </div>

                    <div className="card p-6">
                        <h3 className="font-semibold mb-4" style={{ fontFamily: 'var(--font-display)', color: 'var(--color-forest-700)' }}>
                            Add Services / Medicines
                        </h3>

                        {/* Catalogue search */}
                        {prescriptionPreloaded && (
                            <div
                                className="flex items-start gap-3 px-4 py-3 rounded-xl text-sm mb-4"
                                style={{
                                    background: '#EFF6FF',
                                    border: '1px solid #BFDBFE',
                                    color: '#1E40AF',
                                }}
                            >
                                <Info className="w-4 h-4 mt-0.5 shrink-0" style={{ color: '#3B82F6' }} />
                                <span style={{ flex: 1 }}>
                                    Medicines from the visit prescription were added at catalogue prices, with quantities worked out from
                                    dose, frequency and duration where stated. Check every line before creating the bill.
                                    {rxAiUsed && ' Lines marked "AI match" were matched by AI — confirm they are the right product.'}
                                    {rxUnmatched.length > 0 && (
                                        <span className="block mt-1" style={{ color: '#9A3412' }}>
                                            Not in the catalogue, add manually if dispensed: {rxUnmatched.join(', ')}
                                        </span>
                                    )}
                                </span>
                                <button
                                    onClick={() => setPrescriptionPreloaded(false)}
                                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#93C5FD', lineHeight: 1, padding: 0 }}
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                        )}
                        {/* Catalogue search */}
                        <div className="relative mb-4" ref={catRef}>
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: 'rgba(44,44,44,0.4)' }} />
                            <input
                                className="input-base pl-10"
                                placeholder="Search catalogue by name..."
                                value={catSearch}
                                onChange={e => setCatSearch(e.target.value)}
                                onFocus={() => catalogue.length > 0 && setShowCatDropdown(true)}
                            />
                            {catLoading && (
                                <div className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full border-2 border-t-transparent animate-spin"
                                    style={{ borderColor: 'var(--color-forest-400)', borderTopColor: 'transparent' }} />
                            )}
                            {showCatDropdown && catSearch.length >= 1 && catalogue.length > 0 && (
                                <div
                                    className="absolute top-full left-0 right-0 z-40 rounded-xl overflow-hidden mt-1"
                                    style={{ background: 'white', border: '1px solid var(--color-warm-200)', boxShadow: 'var(--shadow-warm-lg)', maxHeight: 280, overflowY: 'auto' }}
                                >
                                    {catalogue.map((item, idx) => (
                                        <button
                                            key={item.id}
                                            onClick={() => addLine(item)}
                                            className="w-full text-left px-4 py-3 transition-colors flex items-center justify-between"
                                            style={{ borderBottom: idx < catalogue.length - 1 ? '1px solid var(--color-warm-100)' : 'none', background: 'transparent', cursor: 'pointer' }}
                                            onMouseEnter={e => (e.currentTarget.style.background = 'var(--color-warm-50)')}
                                            onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                                        >
                                            <div className="flex items-center justify-between">
                                                <div>
                                                    <p className="font-medium text-sm">{item.name}</p>
                                                    <p className="text-xs" style={{ color: 'rgba(44,44,44,0.5)' }}>
                                                        {item.item_type} · {item.unit} · GST {item.gst_rate === 0 ? 'Nil' : `${item.gst_rate}%`}
                                                        {item.track_stock && item.current_stock !== undefined && (
                                                            <span style={{ color: item.current_stock === 0 ? '#C0392B' : item.current_stock <= (item.low_stock_threshold ?? 0) ? 'var(--color-gold-600)' : 'var(--color-forest-600)' }}>
                                                                {' '}· Stock: {item.current_stock}
                                                            </span>
                                                        )}
                                                    </p>
                                                </div>
                                            </div>
                                            <span className="font-semibold text-sm shrink-0 ml-4" style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-forest-700)' }}>
                                                ₹{item.base_price}
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            )}
                            {showCatDropdown && !catLoading && catalogue.length === 0 && catSearch.length >= 1 && (
                                <div
                                    className="absolute top-full left-0 right-0 z-40 rounded-xl px-4 py-3 mt-1 text-sm"
                                    style={{ background: 'white', border: '1px solid var(--color-warm-200)', color: 'rgba(44,44,44,0.5)' }}
                                >
                                    No items found. <a href="/catalogue" style={{ color: 'var(--color-forest-700)', textDecoration: 'none' }}>Add to catalogue →</a>
                                </div>
                            )}
                        </div>

                        {/* Line items */}
                        {lines.length > 0 && (
                            <div className="overflow-x-auto">
                                <table className="w-full" style={{ borderCollapse: 'collapse' }}>
                                    <thead>
                                        <tr style={{ background: 'var(--color-warm-50)', borderBottom: '1px solid var(--color-warm-200)' }}>
                                            {['Item', 'Qty', 'Rate (₹)', 'GST', 'Total (₹)', ''].map(h => (
                                                <th key={h} className="text-left px-3 py-2 text-xs font-medium" style={{ color: 'rgba(44,44,44,0.5)' }}>
                                                    {h}
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {lines.map((l, idx) => (
                                            <tr key={idx} style={{ borderBottom: '1px solid var(--color-warm-100)' }}>
                                                <td className="px-3 py-2.5">
                                                    <p className="text-sm font-medium">{l.name}</p>
                                                    <p className="text-xs" style={{ color: 'rgba(44,44,44,0.4)' }}>{l.unit}</p>
                                                    {l.rx_source === 'ai' && (
                                                        <p className="text-xs mt-0.5" style={{ color: '#9A3412' }}>
                                                            AI match for &ldquo;{l.rx_prescribed}&rdquo; — please confirm
                                                        </p>
                                                    )}
                                                    {l.track_stock && l.current_stock !== undefined && l.quantity > l.current_stock && (
                                                        <p className="text-xs mt-1 flex items-center gap-1" style={{ color: l.current_stock === 0 ? '#C0392B' : 'var(--color-gold-600)' }}>
                                                            ⚠️ {l.current_stock === 0 ? 'Out of stock — proceed with caution' : `Only ${l.current_stock} in stock — you are billing ${l.quantity}`}
                                                        </p>
                                                    )}
                                                </td>
                                                <td className="px-3 py-2.5">
                                                    <input
                                                        type="number" min={1} value={l.quantity}
                                                        onChange={e => updateLine(idx, 'quantity', parseInt(e.target.value) || 1)}
                                                        className="input-base py-1 text-center"
                                                        style={{ width: 56, fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}
                                                    />
                                                </td>
                                                <td className="px-3 py-2.5">
                                                    {isDoctor ? (
                                                        <input
                                                            type="number" min={0} value={l.unit_price}
                                                            onChange={e => updateLine(idx, 'unit_price', Math.max(0, parseFloat(e.target.value) || 0))}
                                                            className="input-base py-1 text-right"
                                                            style={{ width: 80, fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}
                                                        />
                                                    ) : (
                                                        <span className="text-sm" style={{ fontFamily: 'var(--font-mono)' }}>{l.unit_price.toFixed(2)}</span>
                                                    )}
                                                </td>
                                                <td className="px-3 py-2.5 text-xs" style={{ color: 'rgba(44,44,44,0.5)' }}>
                                                    {l.gst_applicable ? `${l.gst_rate}%` : 'Nil'}<br />
                                                    <span style={{ fontFamily: 'var(--font-mono)' }}>+₹{l.gst_amount}</span>
                                                </td>
                                                <td className="px-3 py-2.5 font-semibold text-sm text-right" style={{ fontFamily: 'var(--font-mono)' }}>
                                                    ₹{l.line_total}
                                                </td>
                                                <td className="px-3 py-2.5">
                                                    <button onClick={() => removeLine(idx)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                                                        <Trash2 className="w-4 h-4" style={{ color: '#C0392B' }} />
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}

                        {lines.length === 0 && (
                            <p className="text-sm text-center py-4" style={{ color: 'rgba(44,44,44,0.4)' }}>
                                No items added yet. Search above to add services or medicines.
                            </p>
                        )}
                    </div>

                    {/* Discount + Notes */}
                    <div className="card p-6 grid md:grid-cols-2 gap-4">
                        <div className="flex flex-col gap-1.5">
                            <label className="text-sm font-medium" style={{ color: 'rgba(44,44,44,0.8)', fontFamily: 'var(--font-sans)' }}>Notes (optional)</label>
                            <AutoResizeTextarea
                                minRows={2}
                                value={notes}
                                onChange={e => setNotes(e.target.value)}
                                placeholder="Additional notes..."
                            />
                        </div>
                        <div className="flex flex-col gap-3">
                            <div className="flex flex-col gap-1.5">
                                <label className="text-sm font-medium" style={{ color: 'rgba(44,44,44,0.8)', fontFamily: 'var(--font-sans)' }}>Discount Type</label>
                                <div className="flex gap-2">
                                    {(['none', 'flat', 'percentage'] as const).map(t => (
                                        <button key={t} type="button"
                                            onClick={() => { setDiscountType(t); setDiscountValue(0) }}
                                            className="flex-1 py-2 rounded-lg text-sm font-medium capitalize transition-all"
                                            style={{
                                                border: `1px solid ${discountType === t ? 'var(--color-forest-700)' : 'var(--color-warm-300)'}`,
                                                background: discountType === t ? 'var(--color-forest-50)' : 'white',
                                                color: discountType === t ? 'var(--color-forest-700)' : 'rgba(44,44,44,0.55)',
                                                cursor: 'pointer',
                                            }}
                                        >
                                            {t === 'percentage' ? '%' : t === 'flat' ? '₹ Flat' : 'None'}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            {discountType !== 'none' && (
                                <Input
                                    label={`Discount ${discountType === 'percentage' ? '(%)' : '(₹)'}`}
                                    type="number" min={0}
                                    value={String(discountValue)}
                                    onChange={e => setDiscountValue(Math.max(0, parseFloat(e.target.value) || 0))}
                                />
                            )}
                            {!isDoctor && maxFrontdeskDiscount !== null && discountType !== 'none' && (
                                <p className="text-xs" style={{ color: discountOverCap ? '#C0392B' : 'rgba(44,44,44,0.5)' }}>
                                    {discountOverCap
                                        ? `This is ${bill.discount_percent.toFixed(1)}% — front desk can give up to ${maxFrontdeskDiscount}%. Ask the doctor for more.`
                                        : `Front desk can give up to ${maxFrontdeskDiscount}% discount.`}
                                </p>
                            )}
                        </div>
                    </div>

                    {/* Summary */}
                    <div className="card p-6">
                        <div className="space-y-2 mb-5">
                            <div className="flex justify-between text-sm" style={{ color: 'rgba(44,44,44,0.6)' }}>
                                <span>Subtotal</span><span style={{ fontFamily: 'var(--font-mono)' }}>₹{subtotal.toFixed(2)}</span>
                            </div>
                            <div className="flex justify-between text-sm" style={{ color: 'rgba(44,44,44,0.6)' }}>
                                <span>GST</span><span style={{ fontFamily: 'var(--font-mono)' }}>₹{totalGst.toFixed(2)}</span>
                            </div>
                            {discountAmt > 0 && (
                                <div className="flex justify-between text-sm" style={{ color: '#C0392B' }}>
                                    <span>Discount</span><span style={{ fontFamily: 'var(--font-mono)' }}>-₹{discountAmt.toFixed(2)}</span>
                                </div>
                            )}
                            <div className="flex justify-between font-semibold text-lg pt-2" style={{ borderTop: '2px solid var(--color-warm-200)', color: 'var(--color-forest-700)' }}>
                                <span>Grand Total</span>
                                <span style={{ fontFamily: 'var(--font-mono)' }}>₹{grandTotal.toFixed(2)}</span>
                            </div>
                        </div>
                        <Button variant="gold" onClick={() => { setAmountPaid(String(minimumAfterDiscount.toFixed(2))); setPaymentError(''); setStep(3) }} disabled={lines.length === 0 || discountOverCap} className="w-full">
                            Continue to Payment →
                        </Button>
                    </div>
                </div>
            )}

            {/* Step 3 — Payment */}
            {step === 3 && (
                <div className="space-y-6 animate-fade-in">
                    <div className="card p-6">
                        <h3 className="font-semibold mb-4" style={{ fontFamily: 'var(--font-display)', color: 'var(--color-forest-700)', fontSize: '1.15rem' }}>
                            Payment Details
                        </h3>

                        {/* Minimum payment info banner */}
                        {minInfo.amount > 0 && (
                            <div
                                className="flex items-start gap-3 px-4 py-3 rounded-xl mb-5"
                                style={{
                                    background: '#FFF8E1',
                                    border: '1px solid #F0D68A',
                                    borderLeft: '4px solid var(--color-gold-400)',
                                }}
                            >
                                <Info className="w-4 h-4 mt-0.5 shrink-0" style={{ color: 'var(--color-gold-500)' }} />
                                <div>
                                    <p className="text-sm font-semibold" style={{ color: '#7A5D00', fontFamily: 'var(--font-sans)' }}>
                                        Minimum Payment Required: ₹{minimumAfterDiscount.toFixed(2)}
                                    </p>
                                    {minInfo.breakdown.length > 0 && (
                                        <div className="mt-1 space-y-0.5">
                                            {minInfo.breakdown.map((b, i) => (
                                                <p key={i} className="text-xs" style={{ color: '#9A7820', fontFamily: 'var(--font-mono)' }}>{b}</p>
                                            ))}
                                        </div>
                                    )}
                                    {minimumAfterDiscount < grandTotal && (
                                        <p className="text-xs mt-1.5" style={{ color: '#9A7820', fontFamily: 'var(--font-sans)' }}>
                                            Balance ₹{(grandTotal - minimumAfterDiscount).toFixed(2)} can be collected at next visit.
                                        </p>
                                    )}
                                </div>
                            </div>
                        )}

                        <div className="grid md:grid-cols-2 gap-5">
                            <div>
                                <label className="text-sm font-medium block mb-3" style={{ color: 'rgba(44,44,44,0.8)', fontFamily: 'var(--font-sans)' }}>
                                    Payment Mode
                                </label>
                                <div className="grid grid-cols-3 gap-2">
                                    {PAYMENT_MODES.map(m => (
                                        <button
                                            key={m}
                                            onClick={() => setPaymentMode(m)}
                                            className="px-3 py-2.5 rounded-lg text-sm font-medium transition-all capitalize"
                                            style={{
                                                border: `1px solid ${paymentMode === m ? 'var(--color-forest-700)' : 'var(--color-warm-300)'}`,
                                                background: paymentMode === m ? 'var(--color-forest-50)' : 'white',
                                                color: paymentMode === m ? 'var(--color-forest-700)' : 'rgba(44,44,44,0.6)',
                                                cursor: 'pointer',
                                            }}
                                        >
                                            {m}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <div>
                                <div>
                                    <label className="text-sm font-medium block mb-1.5" style={{ color: 'rgba(44,44,44,0.8)' }}>
                                        Amount Collecting (₹) — Total: ₹{grandTotal.toFixed(2)}
                                    </label>
                                    <input
                                        type="number"
                                        min={0}
                                        max={grandTotal}
                                        step="0.01"
                                        className="input-base w-full"
                                        style={{ fontFamily: 'var(--font-mono)' }}
                                        value={amountPaid}
                                        onChange={e => {
                                            const v = e.target.value
                                            setAmountPaid(v)
                                            const n = parseFloat(v) || 0
                                            if (n < minimumAfterDiscount && minimumAfterDiscount > 0) {
                                                setPaymentError(`Minimum payment required: ₹${minimumAfterDiscount.toFixed(2)}`)
                                            } else {
                                                setPaymentError('')
                                            }
                                        }}
                                    />
                                    {paymentError && (
                                        <p className="text-xs mt-1.5" style={{ color: '#C0392B', fontFamily: 'var(--font-sans)' }}>{paymentError}</p>
                                    )}
                                </div>
                                <div className="flex gap-2 mt-2">
                                    <button className="text-xs px-3 py-1 rounded-full border"
                                        style={{ borderColor: 'var(--color-forest-200)', color: 'var(--color-forest-700)', cursor: 'pointer', background: 'none' }}
                                        onClick={() => { setAmountPaid(String(grandTotal.toFixed(2))); setPaymentError('') }}>
                                        Full
                                    </button>
                                    <button className="text-xs px-3 py-1 rounded-full border"
                                        style={{ borderColor: 'var(--color-warm-300)', color: 'rgba(44,44,44,0.5)', cursor: 'pointer', background: 'none' }}
                                        onClick={() => { setAmountPaid(String(minimumAfterDiscount.toFixed(2))); setPaymentError('') }}>
                                        Minimum
                                    </button>
                                </div>
                                <p className="text-xs mt-2" style={{ color: 'rgba(44,44,44,0.5)', fontFamily: 'var(--font-sans)' }}>
                                    Status: <Badge variant={
                                        paymentStatus() === 'paid' ? 'green' : paymentStatus() === 'partial' ? 'gold' : 'red'
                                    }>{paymentStatus()}</Badge>
                                </p>
                            </div>
                        </div>
                    </div>

                    <div className="card p-5">
                        <div className="space-y-1.5 mb-4">
                            <div className="flex justify-between text-sm" style={{ color: 'rgba(44,44,44,0.6)' }}>
                                <span>Patient</span><span className="font-medium">{patient?.full_name}</span>
                            </div>
                            <div className="flex justify-between text-sm" style={{ color: 'rgba(44,44,44,0.6)' }}>
                                <span>Items</span><span>{lines.length}</span>
                            </div>
                            <div className="flex justify-between text-sm" style={{ color: 'rgba(44,44,44,0.6)' }}>
                                <span>Total</span>
                                <span className="font-semibold" style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-forest-700)' }}>
                                    ₹{grandTotal.toFixed(2)}
                                </span>
                            </div>
                            <div className="flex justify-between text-sm" style={{ color: 'rgba(44,44,44,0.6)' }}>
                                <span>Amount Collected</span>
                                <span style={{ fontFamily: 'var(--font-mono)' }}>₹{parseFloat(amountPaid) || 0}</span>
                            </div>
                            {minimumAfterDiscount > 0 && (
                                <div className="flex justify-between text-sm" style={{ color: 'rgba(44,44,44,0.6)' }}>
                                    <span>Min. Required</span>
                                    <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-gold-600)' }}>₹{minimumAfterDiscount.toFixed(2)}</span>
                                </div>
                            )}
                        </div>
                        <div className="flex gap-3">
                            <Button variant="gold" onClick={handleSubmit} loading={submitting}
                                disabled={!!paymentError}
                                className="flex-1">
                                Create Bill
                            </Button>
                            <Button variant="secondary" onClick={() => setStep(2)}>← Back</Button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
