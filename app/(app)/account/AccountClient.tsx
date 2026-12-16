'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Save, KeyRound, UserRound, CheckCircle2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { useToast } from '@/components/ui/Toast'
import { createBrowserSupabase } from '@/lib/supabase/browser'

interface Props { fullName: string; email: string; role: string; resetMode: boolean }

export function AccountClient({ fullName, email, role, resetMode }: Props) {
    const router = useRouter()
    const { toast } = useToast()
    const [name, setName] = useState(fullName)
    const [savingName, setSavingName] = useState(false)
    const [password, setPassword] = useState('')
    const [confirm, setConfirm] = useState('')
    const [savingPw, setSavingPw] = useState(false)
    const [pwError, setPwError] = useState<string | null>(null)
    const [pwDone, setPwDone] = useState(false)

    const saveName = async (e: React.FormEvent) => {
        e.preventDefault()
        setSavingName(true)
        try {
            const r = await fetch('/api/account', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ full_name: name }) })
            const j = await r.json().catch(() => null)
            if (!r.ok || !j?.success) { toast('error', j?.error?.message ?? 'Could not save'); return }
            toast('success', 'Name updated')
            router.refresh()
        } finally { setSavingName(false) }
    }

    const savePassword = async (e: React.FormEvent) => {
        e.preventDefault()
        setPwError(null); setPwDone(false)
        if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
            setPwError('Use at least 8 characters with letters and a number'); return
        }
        if (password !== confirm) { setPwError('The passwords do not match'); return }
        setSavingPw(true)
        try {
            const { error } = await createBrowserSupabase().auth.updateUser({ password })
            if (error) { setPwError(/same/i.test(error.message) ? 'Choose a password different from your current one.' : error.message); return }
            setPassword(''); setConfirm(''); setPwDone(true)
            toast('success', 'Password updated')
        } finally { setSavingPw(false) }
    }

    return (
        <div className="space-y-6">
            {resetMode && !pwDone && (
                <div role="status" className="rounded-xl px-4 py-3 text-sm" style={{ background: '#FFFBEB', border: '1px solid #FCD34D', color: '#92400E' }}>
                    You signed in from a password-reset link. Choose a new password below.
                </div>
            )}

            <form onSubmit={saveName} className="card p-6 space-y-4">
                <h2 className="flex items-center gap-2 font-semibold"><UserRound className="w-4 h-4" style={{ color: 'var(--color-forest-700)' }} /> Profile</h2>
                <div className="grid sm:grid-cols-2 gap-4">
                    <Input label="Full name" value={name} onChange={e => setName(e.target.value)} required />
                    <Input label="Email" value={email} disabled hint="Ask the clinic owner to change it" />
                </div>
                <p className="text-xs" style={{ color: 'rgba(44,44,44,0.55)' }}>Role: <b>{role === 'doctor' ? 'Doctor' : 'Front desk'}</b></p>
                <div className="flex justify-end">
                    <Button type="submit" variant="primary" loading={savingName} disabled={name.trim() === fullName.trim()} icon={<Save className="w-4 h-4" />}>Save</Button>
                </div>
            </form>

            <form onSubmit={savePassword} className="card p-6 space-y-4">
                <h2 className="flex items-center gap-2 font-semibold"><KeyRound className="w-4 h-4" style={{ color: 'var(--color-forest-700)' }} /> Password</h2>
                <p className="text-sm" style={{ color: 'rgba(44,44,44,0.6)' }}>
                    Set a password to sign in with your email. If you use Google sign-in, this adds a second way in.
                </p>
                <div className="grid sm:grid-cols-2 gap-4">
                    <Input label="New password" type="password" autoComplete="new-password" autoFocus={resetMode} value={password} onChange={e => setPassword(e.target.value)} hint="8+ characters with letters and a number" />
                    <Input label="Confirm new password" type="password" autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} />
                </div>
                {pwError && <p role="alert" className="text-sm text-red-600">{pwError}</p>}
                {pwDone && <p className="text-sm flex items-center gap-1.5" style={{ color: 'var(--color-forest-700)' }}><CheckCircle2 className="w-4 h-4" /> Password updated.</p>}
                <div className="flex justify-end">
                    <Button type="submit" variant="primary" loading={savingPw} icon={<KeyRound className="w-4 h-4" />}>Update password</Button>
                </div>
            </form>
        </div>
    )
}
