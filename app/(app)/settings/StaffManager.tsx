'use client'

import { useCallback, useEffect, useState } from 'react'
import { UserCheck, UserX, Mail, Trash2, UserPlus, KeyRound, Wand2 } from 'lucide-react'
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

/** Readable temporary password: no look-alike characters, always has a digit. */
function generatePassword(): string {
    const letters = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ'
    const digits = '23456789'
    const pick = (set: string) => set[crypto.getRandomValues(new Uint32Array(1))[0] % set.length]
    let out = ''
    for (let i = 0; i < 8; i++) out += pick(letters)
    return out.slice(0, 4) + '-' + pick(digits) + pick(digits) + '-' + out.slice(4)
}

/**
 * Access control for the clinic. The owner creates email/password logins or
 * pre-approves Google accounts; unexpected Google sign-ins wait here for approval.
 */
export function StaffManager({ currentUserId }: { currentUserId: string }) {
    const { toast } = useToast()
    const [staff, setStaff] = useState<StaffMember[]>([])
    const [invites, setInvites] = useState<Invite[]>([])
    const [loading, setLoading] = useState(true)
    const [busy, setBusy] = useState<string | null>(null)
    const [inviteEmail, setInviteEmail] = useState('')
    const [inviteRole, setInviteRole] = useState<'frontdesk' | 'doctor'>('frontdesk')
    const [method, setMethod] = useState<'password' | 'google'>('password')
    const [newName, setNewName] = useState('')
    const [newPassword, setNewPassword] = useState('')
    const [created, setCreated] = useState<{ email: string; password: string } | null>(null)
    const [pwFor, setPwFor] = useState<string | null>(null)
    const [pwValue, setPwValue] = useState('')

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

    const addStaff = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!inviteEmail.trim()) return
        setBusy('invite')
        setCreated(null)
        try {
            const passwordMode = method === 'password'
            const r = await fetch(passwordMode ? '/api/staff' : '/api/staff/invites', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(passwordMode
                    ? { full_name: newName.trim(), email: inviteEmail.trim(), role: inviteRole, password: newPassword }
                    : { email: inviteEmail.trim(), role: inviteRole }),
            })
            const j = await r.json()
            if (!r.ok || !j.success) { toast('error', j.error?.message ?? 'Could not add'); return }
            if (passwordMode) {
                setCreated({ email: inviteEmail.trim().toLowerCase(), password: newPassword })
                toast('success', `Account created for ${inviteEmail.trim()}`)
                setNewName(''); setNewPassword('')
            } else {
                toast('success', j.data.approved ? `${j.data.email} approved` : `${j.data.email} can now sign in with Google`)
            }
            setInviteEmail('')
            await load()
        } finally {
            setBusy(null)
        }
    }

    const setPassword = async (id: string, email: string) => {
        setBusy(id)
        try {
            const r = await fetch(`/api/staff/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ password: pwValue }),
            })
            const j = await r.json()
            if (!r.ok || !j.success) { toast('error', j.error?.message ?? 'Could not set the password'); return }
            setCreated({ email, password: pwValue })
            toast('success', `New password set for ${email}`)
            setPwFor(null); setPwValue('')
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
            {/* Add staff */}
            <form onSubmit={addStaff} className="rounded-xl p-4 space-y-3" style={{ border: '1px solid var(--color-warm-200)', background: 'white' }}>
                <p className="text-sm font-semibold flex items-center gap-2"><UserPlus className="w-4 h-4" style={{ color: 'var(--color-forest-700)' }} /> Add a staff member</p>
                <div className="flex gap-2 text-xs" role="radiogroup" aria-label="How they will sign in">
                    {(['password', 'google'] as const).map(m => (
                        <button key={m} type="button" role="radio" aria-checked={method === m} onClick={() => setMethod(m)}
                            className="flex-1 rounded-lg px-3 py-2 font-medium"
                            style={{ border: `1px solid ${method === m ? 'var(--color-forest-700)' : 'var(--color-warm-300)'}`, background: method === m ? 'var(--color-forest-50)' : 'white', cursor: 'pointer' }}>
                            {m === 'password' ? 'Email & password' : 'Google sign-in'}
                        </button>
                    ))}
                </div>
                <div className="grid sm:grid-cols-2 gap-2">
                    {method === 'password' && (
                        <input className="input-base" placeholder="Full name" value={newName} onChange={e => setNewName(e.target.value)} aria-label="Full name" required />
                    )}
                    <input className="input-base" type="email" placeholder={method === 'google' ? 'their.google@gmail.com' : 'staff@clinic.com'}
                        value={inviteEmail} onChange={e => setInviteEmail(e.target.value)} aria-label="Email" required />
                    {method === 'password' && (
                        <div className="flex gap-2">
                            <input className="input-base flex-1 font-mono" placeholder="Temporary password" value={newPassword}
                                onChange={e => setNewPassword(e.target.value)} aria-label="Temporary password" required minLength={8} />
                            <button type="button" title="Generate a password" aria-label="Generate a password" onClick={() => setNewPassword(generatePassword())}
                                className="btn-secondary px-3"><Wand2 className="w-4 h-4" /></button>
                        </div>
                    )}
                    <select className="input-base" value={inviteRole} onChange={e => setInviteRole(e.target.value as 'frontdesk' | 'doctor')} aria-label="Role">
                        <option value="frontdesk">Front desk</option>
                        <option value="doctor">Doctor</option>
                    </select>
                </div>
                <div className="flex items-center justify-between gap-3">
                    <p className="text-xs" style={muted}>
                        {method === 'password'
                            ? 'Share the email and temporary password with them. They can change it in My account.'
                            : 'They sign in with this Google account and get the chosen role immediately.'}
                    </p>
                    <Button type="submit" variant="primary" loading={busy === 'invite'} icon={method === 'password' ? <UserPlus className="w-4 h-4" /> : <Mail className="w-4 h-4" />}>
                        {method === 'password' ? 'Create account' : 'Give access'}
                    </Button>
                </div>
            </form>

            {created && (
                <div role="status" className="rounded-xl p-4 text-sm space-y-1" style={{ background: 'var(--color-forest-50)', border: '1px solid var(--color-forest-200)' }}>
                    <p className="font-semibold" style={{ color: 'var(--color-forest-700)' }}>Sign-in details: share these privately</p>
                    <p>Email: <span className="font-mono">{created.email}</span></p>
                    <p>Password: <span className="font-mono">{created.password}</span></p>
                    <div className="flex gap-3 pt-1">
                        <button type="button" className="text-xs font-medium" style={{ color: 'var(--color-forest-700)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                            onClick={() => navigator.clipboard?.writeText(`Sign in at ${window.location.origin}/login\nEmail: ${created.email}\nPassword: ${created.password}`)}>
                            Copy
                        </button>
                        <button type="button" className="text-xs" style={{ ...muted, background: 'none', border: 'none', cursor: 'pointer', padding: 0 }} onClick={() => setCreated(null)}>
                            Hide
                        </button>
                    </div>
                </div>
            )}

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
                                    <Button size="sm" variant="ghost" disabled={busy === s.id} icon={<KeyRound className="w-3.5 h-3.5" />}
                                        onClick={() => { setPwFor(pwFor === s.id ? null : s.id); setPwValue(generatePassword()) }}>
                                        Set password
                                    </Button>
                                )}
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
                                {pwFor === s.id && (
                                    <div className="w-full flex flex-wrap gap-2 pt-2">
                                        <input className="input-base flex-1 font-mono text-sm" value={pwValue} onChange={e => setPwValue(e.target.value)} aria-label={`New password for ${s.email}`} />
                                        <Button size="sm" variant="primary" loading={busy === s.id} onClick={() => setPassword(s.id, s.email)}>Save password</Button>
                                        <Button size="sm" variant="ghost" onClick={() => setPwFor(null)}>Cancel</Button>
                                    </div>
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
