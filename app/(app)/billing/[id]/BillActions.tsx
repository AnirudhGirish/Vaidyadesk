'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Printer, CreditCard, Banknote, Smartphone, Building2, FileCheck, Info } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { PrintPreviewModal } from '@/components/print/PrintPreviewModal'
import { BillPrintA4 } from '@/components/print/BillPrintA4'
import type { BillPrintData, ClinicInfo } from '@/components/print/BillPrintA4'

interface BillActionsProps {
    billId: string
    billNumber: string
    bill: BillPrintData
    clinic: ClinicInfo
    balance: number
    paymentStatus: string
}

const PAYMENT_MODES = [
    { value: 'cash', label: 'Cash', icon: Banknote },
    { value: 'upi', label: 'UPI', icon: Smartphone },
    { value: 'card', label: 'Card', icon: CreditCard },
    { value: 'cheque', label: 'Cheque', icon: FileCheck },
    { value: 'netbanking', label: 'Net Banking', icon: Building2 },
] as const

export default function BillActions({ billId, billNumber, bill, clinic, balance, paymentStatus }: BillActionsProps) {
    const router = useRouter()
    const { toast } = useToast()
    const [showPreview, setShowPreview] = useState(false)
    const [showPayModal, setShowPayModal] = useState(false)
    const [payMode, setPayMode] = useState<string>('cash')
    const [payAmount, setPayAmount] = useState(balance.toFixed(2))
    const [payRef, setPayRef] = useState('')
    const [paying, setPaying] = useState(false)

    const handleRecordPayment = async () => {
        const amount = parseFloat(payAmount)
        if (!amount || amount <= 0) {
            toast('error', 'Enter a valid amount')
            return
        }
        if (amount > balance) {
            toast('error', `Amount cannot exceed outstanding balance (₹${balance.toFixed(2)})`)
            return
        }

        // Calculate compulsory minimum across all items
        const compulsoryTotal = (bill.bill_items ?? []).reduce((sum, item) => {
            const lineTotal = item.line_total ?? 0
            if (item.item_type === 'medicine') return sum + lineTotal
            if (item.is_package) return sum + (lineTotal * 0.5)
            return sum + lineTotal
        }, 0)
        const totalPaid = (bill.payments ?? []).reduce((s, p) => s + Number(p.amount), 0)
        const compulsoryRemaining = Math.max(0, compulsoryTotal - totalPaid)
        if (compulsoryRemaining > 0 && amount < compulsoryRemaining) {
            toast('error', `Minimum ₹${compulsoryRemaining.toFixed(2)} required for compulsory items (consultations, medicines, 50% of packages)`)
            return
        }

        setPaying(true)
        try {
            const res = await fetch('/api/payments', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    bill_id: billId,
                    amount,
                    payment_mode: payMode,
                    reference_number: payRef || undefined,
                    payment_type: 'payment',
                }),
            })
            const json = await res.json()
            if (!res.ok || !json.success) {
                toast('error', json.error?.message ?? 'Payment failed')
                return
            }
            toast('success', `Payment of ₹${amount.toFixed(2)} recorded`)
            setShowPayModal(false)
            setPayRef('')
            router.refresh()
        } catch {
            toast('error', 'Network error — try again')
        } finally {
            setPaying(false)
        }
    }

    const needsRef = payMode !== 'cash'

    return (
        <>
            <div className="flex gap-2">
                <Button
                    variant="secondary"
                    icon={<Printer className="w-4 h-4" />}
                    onClick={() => setShowPreview(true)}
                    size="sm"
                >
                    Print {billNumber}
                </Button>
                {(paymentStatus === 'due' || paymentStatus === 'partial') && (
                    <Button
                        variant="gold"
                        icon={<CreditCard className="w-4 h-4" />}
                        onClick={() => {
                            setPayAmount(balance.toFixed(2))
                            setPayMode('cash')
                            setPayRef('')
                            setShowPayModal(true)
                        }}
                        size="sm"
                    >
                        Collect Payment
                    </Button>
                )}
            </div>

            {showPreview && (
                <PrintPreviewModal
                    title={`Tax Invoice — ${billNumber}`}
                    onClose={() => setShowPreview(false)}
                >
                    <BillPrintA4 bill={bill} clinic={clinic} />
                </PrintPreviewModal>
            )}

            {/* Collect Payment Modal */}
            <Modal open={showPayModal} onClose={() => setShowPayModal(false)} title="Collect Payment" size="md">
                <div className="space-y-5">
                    {/* Bill info summary */}
                    <div
                        className="flex items-center justify-between px-4 py-3 rounded-xl"
                        style={{ background: 'var(--color-warm-50)', border: '1px solid var(--color-warm-200)' }}
                    >
                        <div>
                            <p className="text-xs font-medium" style={{ color: 'rgba(44,44,44,0.5)', fontFamily: 'var(--font-sans)' }}>Bill</p>
                            <p className="text-sm font-semibold" style={{ fontFamily: 'var(--font-mono)' }}>{billNumber}</p>
                        </div>
                        <div className="text-right">
                            <p className="text-xs font-medium" style={{ color: 'rgba(44,44,44,0.5)', fontFamily: 'var(--font-sans)' }}>Outstanding</p>
                            <p className="text-sm font-semibold" style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-gold-600)' }}>₹{balance.toFixed(2)}</p>
                        </div>
                    </div>

                    {/* Compulsory minimum info */}
                    {(() => {
                        const compulsoryTotal = (bill.bill_items ?? []).reduce((sum: number, item) => {
                            const lineTotal = Number(item.line_total ?? 0)
                            if (item.item_type === 'medicine') return sum + lineTotal
                            if (item.is_package) return sum + (lineTotal * 0.5)
                            return sum + lineTotal
                        }, 0)
                        const totalPaid = (bill.payments ?? []).reduce((s: number, p) => s + Number(p.amount), 0)
                        const compulsoryRemaining = Math.max(0, compulsoryTotal - totalPaid)
                        if (compulsoryRemaining > 0) {
                            return (
                                <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg"
                                    style={{ background: '#FFF8E1', border: '1px solid #F0D68A' }}>
                                    <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color: 'var(--color-gold-500)' }} />
                                    <p className="text-xs" style={{ color: '#7A5D00', fontFamily: 'var(--font-sans)' }}>
                                        Minimum ₹{compulsoryRemaining.toFixed(2)} must be collected for compulsory items (consultations, medicines, 50% of packages).
                                    </p>
                                </div>
                            )
                        }
                        return null
                    })()}

                    {/* Payment Mode */}
                    <div>
                        <label className="block text-xs font-medium mb-2" style={{ color: 'rgba(44,44,44,0.6)', fontFamily: 'var(--font-sans)' }}>Payment Mode</label>
                        <div className="flex flex-wrap gap-2">
                            {PAYMENT_MODES.map(({ value, label, icon: Icon }) => (
                                <button
                                    key={value}
                                    onClick={() => setPayMode(value)}
                                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-all"
                                    style={{
                                        border: payMode === value ? '2px solid var(--color-forest-700)' : '1px solid var(--color-warm-300)',
                                        background: payMode === value ? 'var(--color-forest-50)' : 'white',
                                        color: payMode === value ? 'var(--color-forest-700)' : 'rgba(44,44,44,0.6)',
                                        fontFamily: 'var(--font-sans)',
                                        cursor: 'pointer',
                                    }}
                                >
                                    <Icon className="w-3.5 h-3.5" />
                                    {label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Amount */}
                    <div>
                        <label className="block text-xs font-medium mb-1.5" style={{ color: 'rgba(44,44,44,0.6)', fontFamily: 'var(--font-sans)' }}>Amount (₹)</label>
                        <input
                            className="input-base w-full"
                            type="number"
                            min="0.01"
                            step="0.01"
                            max={balance}
                            value={payAmount}
                            onChange={e => setPayAmount(e.target.value)}
                            style={{ fontFamily: 'var(--font-mono)' }}
                        />
                    </div>

                    {/* Reference Number */}
                    {needsRef && (
                        <div>
                            <label className="block text-xs font-medium mb-1.5" style={{ color: 'rgba(44,44,44,0.6)', fontFamily: 'var(--font-sans)' }}>Reference No.</label>
                            <input
                                className="input-base w-full"
                                placeholder="Transaction ID, cheque number, etc."
                                value={payRef}
                                onChange={e => setPayRef(e.target.value)}
                            />
                        </div>
                    )}

                    {/* Actions */}
                    <div className="flex gap-3 justify-end pt-1">
                        <Button variant="secondary" onClick={() => setShowPayModal(false)}>Cancel</Button>
                        <Button variant="gold" loading={paying} onClick={handleRecordPayment}>Record Payment</Button>
                    </div>
                </div>
            </Modal>
        </>
    )
}
