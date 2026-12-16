'use client'
import { useState, useMemo, useCallback, useEffect } from 'react'
import {
    Search, Plus, Wrench, History, Package, AlertTriangle,
    ArrowUp, ArrowDown, Zap, X
} from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { Input } from '@/components/ui/Input'
import { StatCard } from '@/components/ui/StatCard'
import { EmptyState } from '@/components/ui/EmptyState'
import { Skeleton } from '@/components/ui/Skeleton'
import { useToast } from '@/components/ui/Toast'

// Types
interface StockItem {
    id: string
    name: string
    item_type: 'medicine' | 'service'
    current_stock: number
    low_stock_threshold: number
    unit: string
    track_stock: boolean
    is_active: boolean
}

interface StockTransaction {
    id: string
    item_type: string
    item_id: string
    item_name: string
    transaction_type: 'stock_in' | 'bill_deduct' | 'bill_refund' | 'adjustment'
    quantity_change: number
    quantity_before: number
    quantity_after: number
    bill_id: string | null
    notes: string | null
    performed_by: string
    created_at: string
    profiles?: { full_name: string; role: string } | null
}

interface StockClientProps {
    items: StockItem[]
    role: string
}

// Helpers
function stockStatus(item: StockItem): 'in_stock' | 'low' | 'out' {
    if (item.current_stock === 0) return 'out'
    if (item.current_stock <= item.low_stock_threshold) return 'low'
    return 'in_stock'
}

function statusBadge(status: 'in_stock' | 'low' | 'out') {
    const map = {
        in_stock: { variant: 'green' as const, label: 'In Stock' },
        low: { variant: 'gold' as const, label: 'Low Stock' },
        out: { variant: 'red' as const, label: 'Out of Stock' },
    }
    return map[status]
}

function stockColor(item: StockItem): string {
    const s = stockStatus(item)
    if (s === 'out') return '#C0392B'
    if (s === 'low') return 'var(--color-gold-600)'
    return 'var(--color-forest-600)'
}

function rowBorder(item: StockItem): string {
    const s = stockStatus(item)
    if (s === 'out') return '3px solid #C0392B'
    if (s === 'low') return '3px solid var(--color-gold-400)'
    return '3px solid transparent'
}

function formatTxDate(iso: string) {
    return new Date(iso).toLocaleDateString('en-IN', {
        day: '2-digit', month: 'short', year: 'numeric',
    }) + ', ' + new Date(iso).toLocaleTimeString('en-IN', {
        hour: '2-digit', minute: '2-digit', hour12: true,
    })
}

export default function StockClient({ items: initialItems, role }: StockClientProps) {
    const { toast } = useToast()

    // State
    const [items, setItems] = useState(initialItems)
    const [search, setSearch] = useState('')
    const [typeFilter, setTypeFilter] = useState<'all' | 'medicine' | 'service'>('all')
    const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'out'>('all')

    // Modals
    const [addModal, setAddModal] = useState<StockItem | null>(null)
    const [adjustModal, setAdjustModal] = useState<StockItem | null>(null)
    const [historyDrawer, setHistoryDrawer] = useState<StockItem | null>(null)

    // Stats
    const stats = useMemo(() => {
        const total = items.length
        const low = items.filter(i => i.current_stock > 0 && i.current_stock <= i.low_stock_threshold).length
        const out = items.filter(i => i.current_stock === 0).length
        return { total, low, out }
    }, [items])

    // Filtered items
    const filtered = useMemo(() => {
        let f = items
        if (typeFilter !== 'all') f = f.filter(i => i.item_type === typeFilter)
        if (stockFilter === 'low') f = f.filter(i => i.current_stock > 0 && i.current_stock <= i.low_stock_threshold)
        if (stockFilter === 'out') f = f.filter(i => i.current_stock === 0)
        if (search.trim()) {
            const q = search.toLowerCase()
            f = f.filter(i => i.name.toLowerCase().includes(q))
        }
        return f
    }, [items, typeFilter, stockFilter, search])

    // Refresh items after mutations
    const refreshItems = useCallback(async () => {
        try {
            const res = await fetch('/api/stock')
            if (res.ok) {
                const json = await res.json()
                setItems(json.data ?? [])
            }
        } catch { /* ignore */ }
    }, [])

    return (
        <div className="space-y-6">
            {/* Stat Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <StatCard label="Total Products Tracked" value={stats.total} icon={Package} accent="green" />
                <StatCard
                    label="Low Stock Items"
                    value={stats.low}
                    icon={AlertTriangle}
                    accent={stats.low > 0 ? 'gold' : 'green'}
                />
                <div
                    className="card p-5 flex items-center gap-4"
                    style={stats.out > 0 ? { borderLeft: '4px solid #C0392B' } : {}}
                >
                    <div
                        className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                        style={{ background: stats.out > 0 ? 'rgba(192,57,43,0.1)' : 'var(--color-forest-50)' }}
                    >
                        <Package className="w-5 h-5" style={{ color: stats.out > 0 ? '#C0392B' : 'var(--color-forest-600)' }} />
                    </div>
                    <div>
                        <p className="text-2xl font-semibold" style={{ fontFamily: 'var(--font-display)', color: stats.out > 0 ? '#C0392B' : 'var(--color-forest-700)' }}>
                            {stats.out}
                        </p>
                        <p className="text-xs" style={{ color: 'rgba(44,44,44,0.5)', fontFamily: 'var(--font-sans)' }}>Out of Stock</p>
                    </div>
                </div>
            </div>

            {/* Filters */}
            <div className="card p-4 flex flex-wrap items-center gap-3">
                {/* Type toggle */}
                <div className="flex rounded-lg overflow-hidden" style={{ border: '1px solid var(--color-warm-200)' }}>
                    {(['all', 'medicine', 'service'] as const).map(t => (
                        <button
                            key={t}
                            onClick={() => setTypeFilter(t)}
                            className="px-3 py-1.5 text-xs font-medium transition-all"
                            style={{
                                fontFamily: 'var(--font-sans)',
                                background: typeFilter === t ? 'var(--color-forest-700)' : 'transparent',
                                color: typeFilter === t ? 'white' : 'rgba(44,44,44,0.6)',
                                border: 'none', cursor: 'pointer',
                            }}
                        >
                            {t === 'all' ? 'All' : t === 'medicine' ? 'Medicines' : 'Products'}
                        </button>
                    ))}
                </div>
                {/* Stock filter */}
                <div className="flex rounded-lg overflow-hidden" style={{ border: '1px solid var(--color-warm-200)' }}>
                    {(['all', 'low', 'out'] as const).map(f => (
                        <button
                            key={f}
                            onClick={() => setStockFilter(f)}
                            className="px-3 py-1.5 text-xs font-medium transition-all"
                            style={{
                                fontFamily: 'var(--font-sans)',
                                background: stockFilter === f ? (f === 'out' ? '#C0392B' : f === 'low' ? 'var(--color-gold-500)' : 'var(--color-forest-700)') : 'transparent',
                                color: stockFilter === f ? 'white' : 'rgba(44,44,44,0.6)',
                                border: 'none', cursor: 'pointer',
                            }}
                        >
                            {f === 'all' ? 'All Stock' : f === 'low' ? 'Low Stock' : 'Out of Stock'}
                        </button>
                    ))}
                </div>
                {/* Search */}
                <div className="flex-1 min-w-[200px]">
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: 'rgba(44,44,44,0.3)' }} />
                        <input
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            placeholder="Search items..."
                            className="w-full pl-9 pr-4 py-2 text-sm rounded-lg"
                            style={{
                                border: '1px solid var(--color-warm-200)',
                                fontFamily: 'var(--font-sans)',
                                outline: 'none',
                                background: 'white',
                            }}
                        />
                    </div>
                </div>
            </div>

            {/* Table */}
            {filtered.length === 0 ? (
                <div className="card">
                    <EmptyState
                        icon={Package}
                        title={search || stockFilter !== 'all' ? 'No items match your filters' : 'No items with stock tracking enabled'}
                        description={search || stockFilter !== 'all' ? 'Try adjusting your search or filters.' : 'Enable tracking in Catalogue to start managing stock.'}
                    />
                </div>
            ) : (
                <>
                    {/* Desktop table */}
                    <div className="card overflow-hidden hidden md:block">
                        <table className="w-full">
                            <thead>
                                <tr style={{ borderBottom: '1px solid var(--color-warm-200)', background: 'var(--color-warm-50)' }}>
                                    {['Item Name', 'Type', 'Unit', 'Current Stock', 'Low Alert', 'Status', 'Actions'].map(h => (
                                        <th key={h} className="text-left px-5 py-3 text-xs font-semibold uppercase tracking-wider" style={{ color: 'rgba(44,44,44,0.45)', fontFamily: 'var(--font-sans)' }}>
                                            {h}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {filtered.map((item, idx) => {
                                    const status = stockStatus(item)
                                    const badge = statusBadge(status)
                                    return (
                                        <tr
                                            key={item.id}
                                            style={{
                                                borderBottom: idx < filtered.length - 1 ? '1px solid var(--color-warm-100)' : 'none',
                                                borderLeft: rowBorder(item),
                                            }}
                                        >
                                            <td className="px-5 py-3.5">
                                                <p className="font-medium text-sm" style={{ fontFamily: 'var(--font-sans)', color: 'var(--color-charcoal)' }}>{item.name}</p>
                                            </td>
                                            <td className="px-5 py-3.5">
                                                <Badge variant={item.item_type === 'medicine' ? 'green' : 'gold'} className="capitalize text-xs">
                                                    {item.item_type === 'medicine' ? 'Medicine' : 'Product'}
                                                </Badge>
                                            </td>
                                            <td className="px-5 py-3.5 text-sm" style={{ color: 'rgba(44,44,44,0.6)', fontFamily: 'var(--font-sans)' }}>{item.unit}</td>
                                            <td className="px-5 py-3.5">
                                                <span className="text-lg font-semibold" style={{ fontFamily: 'var(--font-mono)', color: stockColor(item) }}>
                                                    {item.current_stock}
                                                </span>
                                            </td>
                                            <td className="px-5 py-3.5 text-sm" style={{ color: 'rgba(44,44,44,0.5)', fontFamily: 'var(--font-mono)' }}>
                                                ≤ {item.low_stock_threshold}
                                            </td>
                                            <td className="px-5 py-3.5">
                                                <Badge variant={badge.variant}>{badge.label}</Badge>
                                            </td>
                                            <td className="px-5 py-3.5">
                                                <div className="flex items-center gap-1.5">
                                                    <Button variant="gold" size="sm" icon={<Plus className="w-3.5 h-3.5" />} onClick={() => setAddModal(item)}>
                                                        Add
                                                    </Button>
                                                    {role === 'doctor' && (
                                                        <Button variant="ghost" size="sm" icon={<Wrench className="w-3.5 h-3.5" />} onClick={() => setAdjustModal(item)}>
                                                            Adjust
                                                        </Button>
                                                    )}
                                                    <button
                                                        onClick={() => setHistoryDrawer(item)}
                                                        className="p-1.5 rounded-lg transition-colors"
                                                        style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'rgba(44,44,44,0.4)' }}
                                                        title="Transaction History"
                                                    >
                                                        <History className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                        </table>
                    </div>

                    {/* Mobile cards */}
                    <div className="md:hidden space-y-3">
                        {filtered.map(item => {
                            const status = stockStatus(item)
                            const badge = statusBadge(status)
                            return (
                                <div key={item.id} className="card p-4 space-y-3" style={{ borderLeft: rowBorder(item) }}>
                                    <div className="flex items-start justify-between">
                                        <div>
                                            <p className="font-medium text-sm" style={{ fontFamily: 'var(--font-sans)' }}>{item.name}</p>
                                            <Badge variant={item.item_type === 'medicine' ? 'green' : 'gold'} className="mt-1 text-xs capitalize">
                                                {item.item_type === 'medicine' ? 'Medicine' : 'Product'}
                                            </Badge>
                                        </div>
                                        <Badge variant={badge.variant}>{badge.label}</Badge>
                                    </div>
                                    <div className="flex items-end justify-between">
                                        <div>
                                            <span className="text-xl font-semibold" style={{ fontFamily: 'var(--font-mono)', color: stockColor(item) }}>
                                                {item.current_stock}
                                            </span>
                                            <span className="text-xs ml-1" style={{ color: 'rgba(44,44,44,0.5)' }}>{item.unit}</span>
                                            <p className="text-xs" style={{ color: 'rgba(44,44,44,0.4)' }}>Alert at ≤ {item.low_stock_threshold}</p>
                                        </div>
                                        <div className="flex gap-1.5">
                                            <Button variant="gold" size="sm" icon={<Plus className="w-3.5 h-3.5" />} onClick={() => setAddModal(item)}>Add</Button>
                                            {role === 'doctor' && (
                                                <Button variant="ghost" size="sm" onClick={() => setAdjustModal(item)}>Adjust</Button>
                                            )}
                                            <button onClick={() => setHistoryDrawer(item)} className="p-1.5 rounded-lg" style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'rgba(44,44,44,0.4)' }}>
                                                <History className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                </>
            )}

            {/* Add Stock Modal */}
            {addModal && (
                <AddStockModal
                    item={addModal}
                    onClose={() => setAddModal(null)}
                    onSuccess={() => { refreshItems(); setAddModal(null) }}
                    toast={toast}
                />
            )}

            {/* Adjust Stock Modal */}
            {adjustModal && (
                <AdjustStockModal
                    item={adjustModal}
                    onClose={() => setAdjustModal(null)}
                    onSuccess={() => { refreshItems(); setAdjustModal(null) }}
                    toast={toast}
                />
            )}

            {/* History Drawer */}
            {historyDrawer && (
                <HistoryDrawer
                    item={historyDrawer}
                    onClose={() => setHistoryDrawer(null)}
                />
            )}
        </div>
    )
}

// ==================== Add Stock Modal ====================
function AddStockModal({ item, onClose, onSuccess, toast }: {
    item: StockItem
    onClose: () => void
    onSuccess: () => void
    toast: (type: 'success' | 'error', msg: string) => void
}) {
    const [qty, setQty] = useState('')
    const [notes, setNotes] = useState('')
    const [loading, setLoading] = useState(false)

    const quantity = parseInt(qty) || 0
    const newTotal = item.current_stock + quantity

    const handleSubmit = async () => {
        if (quantity <= 0) return
        setLoading(true)
        const res = await fetch('/api/stock/add', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                item_type: item.item_type,
                item_id: item.id,
                quantity,
                notes: notes.trim() || undefined,
            }),
        })
        setLoading(false)
        if (res.ok) {
            toast('success', `Stock updated — ${item.name}: ${item.current_stock} → ${newTotal} ${item.unit}`)
            onSuccess()
        } else {
            const json = await res.json()
            toast('error', json.error?.message ?? 'Failed to add stock')
        }
    }

    return (
        <Modal open={true} onClose={onClose} title="Add Stock" size="sm">
            <div className="space-y-5">
                <div>
                    <p className="font-semibold" style={{ fontFamily: 'var(--font-display)', color: 'var(--color-forest-700)' }}>{item.name}</p>
                    <p className="text-sm mt-1" style={{ color: 'rgba(44,44,44,0.5)' }}>
                        Current Stock: <strong style={{ fontFamily: 'var(--font-mono)', color: stockColor(item) }}>{item.current_stock}</strong> {item.unit}
                    </p>
                </div>
                <div>
                    <label className="text-xs font-medium mb-1 block" style={{ color: 'rgba(44,44,44,0.7)', fontFamily: 'var(--font-sans)' }}>
                        Quantity to Add
                    </label>
                    <div className="flex items-center gap-2">
                        <Input
                            type="number"
                            min="1"
                            value={qty}
                            onChange={(e) => setQty(e.target.value)}
                            placeholder="0"
                            className="flex-1"
                            autoFocus
                        />
                        <span className="text-sm" style={{ color: 'rgba(44,44,44,0.5)' }}>{item.unit}</span>
                    </div>
                </div>
                <div>
                    <label className="text-xs font-medium mb-1 block" style={{ color: 'rgba(44,44,44,0.7)', fontFamily: 'var(--font-sans)' }}>
                        Notes (optional)
                    </label>
                    <Input
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="e.g. Received from supplier"
                    />
                </div>
                {quantity > 0 && (
                    <div className="p-3 rounded-lg" style={{ background: 'var(--color-forest-50)', border: '1px solid var(--color-forest-100)' }}>
                        <p className="text-sm font-medium" style={{ color: 'var(--color-forest-700)', fontFamily: 'var(--font-sans)' }}>
                            New Stock Total: <strong style={{ fontFamily: 'var(--font-mono)' }}>{newTotal}</strong> {item.unit}
                        </p>
                    </div>
                )}
                <div className="flex gap-3 justify-end">
                    <Button variant="secondary" onClick={onClose}>Cancel</Button>
                    <Button variant="gold" onClick={handleSubmit} loading={loading} disabled={quantity <= 0} icon={<Plus className="w-4 h-4" />}>
                        Add Stock
                    </Button>
                </div>
            </div>
        </Modal>
    )
}

// ==================== Adjust Stock Modal ====================
function AdjustStockModal({ item, onClose, onSuccess, toast }: {
    item: StockItem
    onClose: () => void
    onSuccess: () => void
    toast: (type: 'success' | 'error', msg: string) => void
}) {
    const [newQty, setNewQty] = useState(String(item.current_stock))
    const [notes, setNotes] = useState('')
    const [loading, setLoading] = useState(false)

    const newQuantity = parseInt(newQty) || 0
    const diff = newQuantity - item.current_stock

    const handleSubmit = async () => {
        if (!notes.trim()) return
        setLoading(true)
        const res = await fetch('/api/stock/adjust', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                item_type: item.item_type,
                item_id: item.id,
                new_quantity: newQuantity,
                notes: notes.trim(),
            }),
        })
        setLoading(false)
        if (res.ok) {
            toast('success', `Stock adjusted — ${item.name}: ${item.current_stock} → ${newQuantity} ${item.unit}`)
            onSuccess()
        } else {
            const json = await res.json()
            toast('error', json.error?.message ?? 'Failed to adjust stock')
        }
    }

    return (
        <Modal open={true} onClose={onClose} title="Adjust Stock — Doctor Only" size="sm">
            <div className="space-y-5">
                <div>
                    <p className="font-semibold" style={{ fontFamily: 'var(--font-display)', color: 'var(--color-forest-700)' }}>{item.name}</p>
                    <p className="text-sm mt-1" style={{ color: 'rgba(44,44,44,0.5)' }}>
                        Current Stock: <strong style={{ fontFamily: 'var(--font-mono)' }}>{item.current_stock}</strong> {item.unit}
                    </p>
                </div>
                <div>
                    <label className="text-xs font-medium mb-1 block" style={{ color: 'rgba(44,44,44,0.7)', fontFamily: 'var(--font-sans)' }}>Set Stock To</label>
                    <div className="flex items-center gap-2">
                        <Input type="number" min="0" value={newQty} onChange={(e) => setNewQty(e.target.value)} className="flex-1" autoFocus />
                        <span className="text-sm" style={{ color: 'rgba(44,44,44,0.5)' }}>{item.unit}</span>
                    </div>
                </div>
                <div>
                    <label className="text-xs font-medium mb-1 block" style={{ color: 'rgba(44,44,44,0.7)', fontFamily: 'var(--font-sans)' }}>
                        Reason <span style={{ color: '#C0392B' }}>*</span>
                    </label>
                    <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Damaged stock removed" />
                </div>
                {diff !== 0 && (
                    <div className="p-3 rounded-lg" style={{ background: diff > 0 ? 'var(--color-forest-50)' : 'rgba(192,57,43,0.06)', border: `1px solid ${diff > 0 ? 'var(--color-forest-100)' : 'rgba(192,57,43,0.15)'}` }}>
                        <p className="text-sm" style={{ color: diff > 0 ? 'var(--color-forest-700)' : '#C0392B', fontFamily: 'var(--font-sans)' }}>
                            Change: {item.current_stock} → {newQuantity} ({diff > 0 ? '+' : ''}{diff} {item.unit})
                        </p>
                    </div>
                )}
                <div className="flex gap-3 justify-end">
                    <Button variant="secondary" onClick={onClose}>Cancel</Button>
                    <Button variant="primary" onClick={handleSubmit} loading={loading} disabled={!notes.trim() || diff === 0} icon={<Wrench className="w-4 h-4" />}>
                        Save Adjustment
                    </Button>
                </div>
            </div>
        </Modal>
    )
}

// ==================== History Drawer ====================
function HistoryDrawer({ item, onClose }: { item: StockItem; onClose: () => void }) {
    const [transactions, setTransactions] = useState<StockTransaction[]>([])
    const [loading, setLoading] = useState(true)

    // Fetch transaction history
    useEffect(() => {
        (async () => {
            setLoading(true)
            try {
                const res = await fetch(`/api/stock/transactions?item_id=${item.id}&per_page=50`)
                if (res.ok) {
                    const json = await res.json()
                    setTransactions(json.data ?? [])
                }
            } finally {
                setLoading(false)
            }
        })()
    }, [item.id])

    const txConfig = {
        stock_in: { icon: ArrowUp, color: 'var(--color-forest-600)', bg: 'var(--color-forest-50)', label: 'Stock Added' },
        bill_deduct: { icon: ArrowDown, color: '#C0392B', bg: 'rgba(192,57,43,0.06)', label: 'Bill Deduction' },
        bill_refund: { icon: ArrowUp, color: 'var(--color-forest-400)', bg: 'rgba(26,61,43,0.04)', label: 'Bill Refund' },
        adjustment: { icon: Zap, color: 'var(--color-gold-600)', bg: 'rgba(184,146,42,0.08)', label: 'Adjustment' },
    }

    return (
        <>
            {/* Backdrop */}
            <div className="fixed inset-0 z-40 animate-fade-in" style={{ background: 'rgba(13,31,22,0.3)', backdropFilter: 'blur(2px)' }} onClick={onClose} />
            {/* Drawer */}
            <div className="fixed top-0 right-0 bottom-0 z-50 bg-white w-full max-w-md animate-slide-up overflow-y-auto" style={{ boxShadow: 'var(--shadow-warm-xl)' }}>
                <div className="flex items-center justify-between p-5" style={{ borderBottom: '1px solid var(--color-warm-200)', position: 'sticky', top: 0, background: 'white', zIndex: 10 }}>
                    <div>
                        <h3 className="font-semibold" style={{ fontFamily: 'var(--font-display)', color: 'var(--color-forest-700)', fontSize: '1.1rem' }}>
                            Stock History
                        </h3>
                        <p className="text-xs mt-0.5" style={{ color: 'rgba(44,44,44,0.5)' }}>{item.name}</p>
                    </div>
                    <button onClick={onClose} className="p-2 rounded-lg" style={{ background: 'transparent', border: 'none', cursor: 'pointer' }}>
                        <X className="w-5 h-5" style={{ color: 'rgba(44,44,44,0.5)' }} />
                    </button>
                </div>
                <div className="p-4 space-y-1">
                    {loading ? (
                        Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-xl" />)
                    ) : transactions.length === 0 ? (
                        <div className="py-12 text-center">
                            <History className="w-8 h-8 mx-auto mb-3" style={{ color: 'var(--color-warm-300)' }} />
                            <p className="text-sm" style={{ color: 'rgba(44,44,44,0.45)' }}>No stock history yet</p>
                        </div>
                    ) : (
                        transactions.map(tx => {
                            const cfg = txConfig[tx.transaction_type]
                            const Icon = cfg.icon
                            return (
                                <div key={tx.id} className="p-3.5 rounded-xl" style={{ background: cfg.bg }}>
                                    <div className="flex items-start gap-3">
                                        <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5" style={{ background: 'white', border: `1px solid ${cfg.color}30` }}>
                                            <Icon className="w-4 h-4" style={{ color: cfg.color }} />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center justify-between">
                                                <p className="text-sm font-medium" style={{ color: cfg.color, fontFamily: 'var(--font-sans)' }}>
                                                    {tx.quantity_change > 0 ? '+' : ''}{tx.quantity_change} {cfg.label}
                                                </p>
                                            </div>
                                            <p className="text-xs mt-0.5" style={{ color: 'rgba(44,44,44,0.5)', fontFamily: 'var(--font-mono)' }}>
                                                {tx.quantity_before} → {tx.quantity_after}
                                                {tx.notes && <span style={{ fontFamily: 'var(--font-sans)' }}> · {tx.notes}</span>}
                                            </p>
                                            <p className="text-xs mt-1" style={{ color: 'rgba(44,44,44,0.35)' }}>
                                                {tx.profiles?.full_name ?? 'System'} · {formatTxDate(tx.created_at)}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            )
                        })
                    )}
                </div>
            </div>
        </>
    )
}
