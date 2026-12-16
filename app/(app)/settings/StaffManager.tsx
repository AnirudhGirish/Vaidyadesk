'use client'

import { useCallback, useEffect, useState } from 'react'
import { UserCheck, UserX, Mail, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'

interface StaffMember {
    id: string
    email: string
    full_name: string
    role: 'doctor' | 'frontdesk'
    is_active: boolean
    created_at: string
}

interface Invite {
    email: string
    role: 'doctor' | 'frontdesk'
    created_at: string
}

const roleLabel = (r: string) => (r === 'doctor' ? 'Doctor' : 'Front desk')

/**
 * Access control for the clinic. New Google sign-ins wait here until the
 * doctor approves them; invited emails are approved automatically on first sign-in.
 */
export function StaffManager({ currentUserId }: { currentUserId: string }) {
    const { toast } = useToast()
    const [staff, setStaff] = useState<StaffMember[]>([])
    const [invites, setInvites] = useState<Invite[]>([])
    const [loading, setLoading] = useState(true)
    const [busy, setBusy] = useState<string | null>(null)
    const [inviteEmail, setInviteEmail] = useState('')
    const [inviteRole, setInviteRole] = useState<'frontdesk' | 'doctor'>('frontdesk')

    const load = useCallback(async () => {
        try {
            const r = await fetch('/api/staff')
            const j = await r.json()
            if (j.success) {
                setStaff(j.data.staff ?? [])
                setInvites(j.data.invites ?? [])
            }
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        let cancelled = false
        fetch('/api/staff').then(r => r.json()).then(j => {
            if (cancelled || !j.success) return
            setStaff(j.data.staff ?? [])
            setInvites(j.data.invites ?? [])
        }).finally(() => { if (!cancelled) setLoading(false) })
        return () => { cancelled = true }
    }, [])

    const update = async (id: string, body: Record<string, unknown>, done: string) => {
        setBusy(id)
        try {
            const r = await fetch(`/api/staff/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            })
            const j = await r.json()
            if (!r.ok || !j.success) { toast('error', j.error?.message ?? 'Could not update'); return }
            toast('success', done)
            await load()
        } finally {
            setBusy(null)
        }
    }

    const sendInvite = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!inviteEmail.trim()) return
        setBusy('invite')
        try {
            const r = await fetch('/api/staff/invites', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: inviteEmail.trim(), role: inviteRole }),
            })
            const j = await r.json()
            if (!r.ok || !j.success) { toast('error', j.error?.message ?? 'Could not add'); return }
            toast('success', j.data.approved
                ? `${j.data.email} approved`
                : `${j.data.email} can now sign in with Google`)
            setInviteEmail('')
            await load()
        } finally {
            setBusy(null)
        }
    }

    const removeInvite = async (email: string) => {
        setBusy(email)
        try {
            const r = await fetch(`/api/staff/invites?email=${encodeURIComponent(email)}`, { method: 'DELETE' })
            if (r.ok) { toast('success', 'Invite removed'); await load() }
        } finally {
            setBusy(null)
        }
    }

    const pending = staff.filter(s => !s.is_active)
    const active = staff.filter(s => s.is_active)
    const muted = { color: 'rgba(44,44,44,0.5)', fontFamily: 'var(--font-sans)' } as const

    if (loading) return <p className="text-sm" style={muted}>Loading staff…</p>

    return (
        <div className="space-y-6">
            {/* Invite */}
            <form onSubmit={sendInvite} className="flex flex-col sm:flex-row gap-2">
                <input
                    className="input-base flex-1"
                    type="email"
                    placeholder="staff.member@gmail.com"
                    value={inviteEmail}
                    onChange={e => setInviteEmail(e.target.value)}
                    aria-label="Email to invite"
                />
                <select className="input-base sm:w-40" value={inviteRole} onChange={e => setInviteRole(e.target.value as 'frontdesk' | 'doctor')} aria-label="Role">
                    <option value="frontdesk">Front desk</option>
                    <option value="doctor">Doctor</option>
                </select>
                <Button type="submit" variant="primary" loading={busy === 'invite'} icon={<Mail className="w-4 h-4" />}>
                    Give access
                </Button>
            </form>
            <p className="text-xs -mt-4" style={muted}>
                The person signs in with this Google account and gets the chosen role immediately.
            </p>

            {/* Pending approvals */}
            {pending.length > 0 && (
                <div>
                    <p className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: '#9A7820' }}>
                        Waiting for approval ({pending.length})
                    </p>
                    <div className="space-y-2">
                        {pending.map(s => (
                            <div key={s.id} className="flex flex-wrap items-center gap-3 p-3 rounded-xl" style={{ background: '#FFF8E1', border: '1px solid #F0D68A' }}>
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm font-medium truncate">{s.full_name || s.email}</p>
                                    <p className="text-xs truncate" style={muted}>{s.email}</p>
                                </div>
                                <Button size="sm" variant="primary" loading={busy === s.id} icon={<UserCheck className="w-3.5 h-3.5" />}
                                    onClick={() => update(s.id, { is_active: true, role: 'frontdesk' }, `${s.email} approved as front desk`)}>
                                    Approve as front desk
                                </Button>
                                <Button size="sm" variant="secondary" disabled={busy === s.id}
                                    onClick={() => update(s.id, { is_active: true, role: 'doctor' }, `${s.email} approved as doctor`)}>
                                    As doctor
                                </Button>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Active staff */}
            <div>
                <p className="text-xs font-semibold uppercase tracking-wider mb-2" style={muted}>Active staff</p>
                <div className="space-y-2">
                    {active.map(s => {
                        const self = s.id === currentUserId
                        return (
                            <div key={s.id} className="flex flex-wrap items-center gap-3 p-3 rounded-xl" style={{ background: 'var(--color-warm-50)', border: '1px solid var(--color-warm-200)' }}>
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm font-medium truncate">{s.full_name || s.email}{self ? ' (you)' : ''}</p>
                                    <p className="text-xs truncate" style={muted}>{s.email}</p>
                                </div>
                                <select
                                    className="input-base py-1.5 text-sm w-36"
                                    value={s.role}
                                    disabled={self || busy === s.id}
                                    onChange={e => update(s.id, { role: e.target.value }, `Role changed to ${roleLabel(e.target.value)}`)}
                                    aria-label={`Role for ${s.email}`}
                                >
                                    <option value="frontdesk">Front desk</option>
                                    <option value="doctor">Doctor</option>
                                </select>
                                {!self && (
                                    <Button size="sm" variant="ghost" disabled={busy === s.id} icon={<UserX className="w-3.5 h-3.5" />}
                                        onClick={() => {
                                            if (confirm(`Remove access for ${s.email}? They will be signed out of the clinic.`)) {
                                                update(s.id, { is_active: false }, `Access removed for ${s.email}`)
                                            }
                                        }}>
                                        Remove access
                                    </Button>
                                )}
                            </div>
                        )
                    })}
                </div>
            </div>

            {/* Open invites */}
            {invites.length > 0 && (
                <div>
                    <p className="text-xs font-semibold uppercase tracking-wider mb-2" style={muted}>Invited, not signed in yet</p>
                    <div className="space-y-1">
                        {invites.map(inv => (
                            <div key={inv.email} className="flex items-center gap-3 px-3 py-2 rounded-lg" style={{ border: '1px dashed var(--color-warm-300)' }}>
                                <p className="text-sm flex-1 truncate">{inv.email}</p>
                                <span className="text-xs" style={muted}>{roleLabel(inv.role)}</span>
                                <button
                                    onClick={() => removeInvite(inv.email)}
                                    disabled={busy === inv.email}
                                    aria-label={`Remove invite for ${inv.email}`}
                                    style={{ background: 'none', border: 'none', cursor: 'pointer' }}
                                >
                                    <Trash2 className="w-4 h-4" style={{ color: '#C0392B' }} />
                                </button>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    )
}
