'use client'

import { useMemo, useState } from 'react'
import {
    Check, X, Copy, Database, ExternalLink, KeyRound, Building2, UserRound, RefreshCw,
    ArrowRight, ArrowLeft, Stethoscope, Leaf, Smile, CheckCircle2, AlertTriangle, Download,
} from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { createBrowserSupabase } from '@/lib/supabase/browser'
import type { SetupStage, EnvCheck } from '@/lib/setup/status'

interface Props {
    productName: string
    stage: SetupStage
    env: EnvCheck
    projectRef: string | null
    dbError: string | null
    pending: string[]
    isFreshDatabase: boolean
    tokenRequired: boolean
    tokenConfigured: boolean
    googleEnabled: boolean
}

const STEPS = [
    { key: 'env', label: 'Connect Supabase', icon: KeyRound },
    { key: 'database', label: 'Prepare database', icon: Database },
    { key: 'setup', label: 'Clinic & owner', icon: Building2 },
] as const

const COLOURS = [
    { name: 'Forest', value: '#1A3D2B' },
    { name: 'Ocean', value: '#1E4E79' },
    { name: 'Teal', value: '#0F5E5C' },
    { name: 'Plum', value: '#5B2A5E' },
    { name: 'Slate', value: '#2F3A4A' },
    { name: 'Crimson', value: '#7A1F2B' },
]

const muted = { color: 'rgba(44,44,44,0.6)', fontFamily: 'var(--font-sans)' } as const

export function SetupClient(props: Props) {
    const { stage, productName } = props
    const activeIndex = stage === 'done' ? STEPS.length : STEPS.findIndex(s => s.key === stage)

    return (
        <div className="min-h-screen py-10 px-4" style={{ background: 'var(--color-warm-50)' }}>
            <div className="max-w-2xl mx-auto">
                <div className="flex items-center gap-3 mb-8">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: 'var(--color-forest-700)' }}>
                        <Stethoscope className="w-5 h-5 text-white" />
                    </div>
                    <div>
                        <p className="text-xs uppercase tracking-widest" style={muted}>{productName}</p>
                        <h1 className="text-2xl font-semibold" style={{ fontFamily: 'var(--font-display)', color: 'var(--color-forest-700)' }}>
                            {stage === 'done' ? 'Your clinic is ready' : 'Set up your clinic'}
                        </h1>
                    </div>
                </div>

                {/* Progress */}
                <ol className="flex gap-2 mb-8" aria-label="Setup progress">
                    {STEPS.map((s, i) => {
                        const done = i < activeIndex
                        const current = i === activeIndex
                        return (
                            <li key={s.key} className="flex-1">
                                <div className="h-1.5 rounded-full mb-2" style={{ background: done || current ? 'var(--color-forest-700)' : 'var(--color-warm-200)', opacity: current ? 0.55 : 1 }} />
                                <p className="text-xs font-medium flex items-center gap-1" style={{ color: done || current ? 'var(--color-forest-700)' : 'rgba(44,44,44,0.4)' }}>
                                    {done ? <Check className="w-3.5 h-3.5" /> : <s.icon className="w-3.5 h-3.5" />}
                                    {s.label}
                                </p>
                            </li>
                        )
                    })}
                </ol>

                {stage === 'env' && <EnvStep {...props} />}
                {stage === 'database' && <DatabaseStep {...props} />}
                {stage === 'setup' && <ClinicStep {...props} />}
                {stage === 'done' && <DoneStep />}
            </div>
        </div>
    )
}

/* ─── Step 1: environment ─────────────────────────────────────────── */

function EnvStep({ env }: Props) {
    const rows: Array<{ name: string; ok: boolean; hint: string; optional?: boolean }> = [
        { name: 'NEXT_PUBLIC_SUPABASE_URL', ok: env.supabaseUrl, hint: 'Project URL, e.g. https://abcd1234.supabase.co' },
        { name: 'NEXT_PUBLIC_SUPABASE_ANON_KEY', ok: env.anonKey, hint: 'The "anon" / publishable key' },
        { name: 'SUPABASE_SERVICE_ROLE_KEY', ok: env.serviceRoleKey, hint: 'The "service_role" / secret key. Keep it private.' },
        { name: 'GEMINI_API_KEY', ok: env.gemini, hint: 'Optional, for the AI assistant', optional: true },
    ]
    return (
        <div className="card p-6 space-y-5">
            <StepTitle icon={KeyRound} title="Connect your Supabase project"
                subtitle="Supabase stores the clinic's data and handles sign-in. A free project is enough to start." />
            <ol className="space-y-3 text-sm list-decimal pl-5" style={{ fontFamily: 'var(--font-sans)' }}>
                <li>Create a project at{' '}
                    <a href="https://supabase.com/dashboard/new" target="_blank" rel="noreferrer" className="underline" style={{ color: 'var(--color-forest-700)' }}>supabase.com</a>.
                    Pick the region closest to the clinic.</li>
                <li>Open <b>Project Settings → API</b> and copy the URL and keys.</li>
                <li>In the app folder, copy the example file and paste the values in:
                    <CodeBlock text="cp .env.example .env.local" />
                </li>
                <li>Restart the app (<code>npm run dev</code>), then check again.</li>
            </ol>
            <div className="rounded-xl overflow-hidden" style={{ border: '1px solid var(--color-warm-200)' }}>
                {rows.map(r => (
                    <div key={r.name} className="flex items-start gap-3 px-4 py-3 text-sm" style={{ borderBottom: '1px solid var(--color-warm-100)', background: 'white' }}>
                        <StatusDot ok={r.ok} optional={r.optional} />
                        <div className="min-w-0">
                            <p className="font-mono text-xs break-all">{r.name}</p>
                            <p className="text-xs mt-0.5" style={muted}>{r.hint}</p>
                        </div>
                    </div>
                ))}
            </div>
            <CheckAgain />
        </div>
    )
}

/* ─── Step 2: database ───────────────────────────────────────────── */

function DatabaseStep({ projectRef, dbError, pending, isFreshDatabase }: Props) {
    const [copied, setCopied] = useState(false)
    const [copyError, setCopyError] = useState<string | null>(null)
    const editorUrl = projectRef ? `https://supabase.com/dashboard/project/${projectRef}/sql/new` : 'https://supabase.com/dashboard'

    const copySql = async () => {
        setCopyError(null)
        try {
            const res = await fetch('/api/setup/sql', { cache: 'no-store' })
            if (!res.ok) throw new Error('Could not load the SQL')
            await navigator.clipboard.writeText(await res.text())
            setCopied(true)
            setTimeout(() => setCopied(false), 4000)
        } catch {
            setCopyError('Copy failed. Use "Download SQL" instead and paste the file contents.')
        }
    }

    if (dbError) {
        return (
            <div className="card p-6 space-y-5">
                <StepTitle icon={Database} title="Can't reach the database" subtitle="The app found your settings but could not talk to Supabase." />
                <Notice tone="error">{dbError}</Notice>
                <p className="text-sm" style={muted}>Fix the value in <code>.env.local</code>, restart the app, then check again.</p>
                <CheckAgain />
            </div>
        )
    }

    return (
        <div className="card p-6 space-y-5">
            <StepTitle icon={Database}
                title={isFreshDatabase ? 'Create the clinic database' : 'Update the clinic database'}
                subtitle={isFreshDatabase
                    ? 'One script creates every table, security rule and function the clinic needs.'
                    : `Your database needs ${pending.length} update${pending.length === 1 ? '' : 's'} before this version of the app can run.`} />
            <ol className="space-y-4 text-sm list-decimal pl-5" style={{ fontFamily: 'var(--font-sans)' }}>
                <li>
                    Copy the setup SQL.
                    <div className="flex flex-wrap gap-2 mt-2">
                        <Button type="button" variant="primary" size="sm" onClick={copySql} icon={copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}>
                            {copied ? 'Copied' : 'Copy SQL'}
                        </Button>
                        <a href="/api/setup/sql" download="clinic-setup.sql" className="btn-secondary inline-flex items-center gap-2 text-sm px-3 py-1.5" style={{ textDecoration: 'none' }}>
                            <Download className="w-4 h-4" /> Download SQL
                        </a>
                    </div>
                    {copyError && <p className="text-xs text-red-600 mt-2">{copyError}</p>}
                </li>
                <li>
                    Open the Supabase SQL editor, paste, and click <b>Run</b>.
                    <div className="mt-2">
                        <a href={editorUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm font-medium" style={{ color: 'var(--color-forest-700)' }}>
                            Open SQL editor <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                    </div>
                </li>
                <li>Come back here and check again.</li>
            </ol>
            <details className="text-sm" style={muted}>
                <summary className="cursor-pointer">Prefer the command line?</summary>
                <p className="mt-2">With the Supabase CLI, from the app folder:</p>
                <CodeBlock text={`npx supabase link --project-ref ${projectRef ?? '<project-ref>'}\nnpx supabase db push`} />
            </details>
            <details className="text-sm" style={muted}>
                <summary className="cursor-pointer">What will run ({pending.length} file{pending.length === 1 ? '' : 's'})</summary>
                <ul className="mt-2 font-mono text-xs space-y-1">{pending.map(f => <li key={f}>{f}</li>)}</ul>
            </details>
            <CheckAgain />
        </div>
    )
}

/* ─── Step 3: clinic + owner ─────────────────────────────────────── */

function ClinicStep({ tokenRequired, tokenConfigured, googleEnabled }: Props) {
    const timezones = useMemo(() => {
        try { return Intl.supportedValuesOf('timeZone') } catch { return ['Asia/Kolkata'] }
    }, [])
    const [part, setPart] = useState<1 | 2>(1)
    const [clinicName, setClinicName] = useState('')
    const [practice, setPractice] = useState<'general' | 'ayurveda' | 'dental'>('general')
    const [phone, setPhone] = useState('')
    const [address, setAddress] = useState('')
    const [timezone, setTimezone] = useState(() => {
        try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata' } catch { return 'Asia/Kolkata' }
    })
    const [colour, setColour] = useState(COLOURS[0].value)
    const [ownerName, setOwnerName] = useState('')
    const [ownerEmail, setOwnerEmail] = useState('')
    const [method, setMethod] = useState<'password' | 'google'>('password')
    const [password, setPassword] = useState('')
    const [confirm, setConfirm] = useState('')
    const [qualification, setQualification] = useState('')
    const [registration, setRegistration] = useState('')
    const [starter, setStarter] = useState(true)
    const [token, setToken] = useState('')
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [finishedGoogle, setFinishedGoogle] = useState<string | null>(null)

    const blockedByToken = tokenRequired && !tokenConfigured

    const next = (e: React.FormEvent) => {
        e.preventDefault()
        if (clinicName.trim().length < 2) { setError('Enter the clinic name'); return }
        setError(null)
        setPart(2)
    }

    const submit = async (e: React.FormEvent) => {
        e.preventDefault()
        setError(null)
        if (method === 'password') {
            if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
                setError('Use a password of at least 8 characters with letters and a number'); return
            }
            if (password !== confirm) { setError('The passwords do not match'); return }
        }
        setBusy(true)
        try {
            const res = await fetch('/api/setup', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    token: token || undefined,
                    owner: { full_name: ownerName, email: ownerEmail, password: method === 'password' ? password : undefined },
                    clinic: {
                        clinic_name: clinicName, practice_type: practice, phone, address, timezone,
                        brand_primary_color: colour, doctor_qualification: qualification, doctor_registration: registration,
                    },
                    starter_catalogue: starter,
                }),
            })
            const json = await res.json().catch(() => null)
            if (!res.ok || !json?.success) { setError(json?.error?.message ?? 'Setup failed. Please try again.'); return }

            if (method === 'google') { setFinishedGoogle(ownerEmail); return }
            const supabase = createBrowserSupabase()
            const { error: signInError } = await supabase.auth.signInWithPassword({ email: ownerEmail.trim(), password })
            window.location.href = signInError ? '/login' : '/auth/redirect'
        } catch {
            setError('Network error. Please try again.')
        } finally {
            setBusy(false)
        }
    }

    if (finishedGoogle) {
        return (
            <div className="card p-6 space-y-4 text-center">
                <CheckCircle2 className="w-10 h-10 mx-auto" style={{ color: 'var(--color-forest-700)' }} />
                <h2 className="text-xl font-semibold" style={{ fontFamily: 'var(--font-display)', color: 'var(--color-forest-700)' }}>Clinic created</h2>
                <p className="text-sm" style={muted}>Sign in with Google as <b>{finishedGoogle}</b> to open the dashboard.</p>
                <a href="/login" className="btn-primary inline-flex items-center gap-2" style={{ textDecoration: 'none' }}>Go to sign in <ArrowRight className="w-4 h-4" /></a>
            </div>
        )
    }

    if (blockedByToken) {
        return (
            <div className="card p-6 space-y-4">
                <StepTitle icon={KeyRound} title="Add a setup code first" subtitle="This is a production deployment, so setup is protected." />
                <p className="text-sm" style={muted}>
                    Anyone who opens a fresh public address could otherwise claim the clinic. Choose any long random
                    value, add it as <code>SETUP_TOKEN</code> in your hosting environment variables, redeploy, and enter it here.
                </p>
                <CodeBlock text="openssl rand -hex 24" />
                <p className="text-sm" style={muted}>Or run the app on your computer with the same Supabase settings and finish setup there.</p>
                <CheckAgain />
            </div>
        )
    }

    return (
        <div className="card p-6">
            {part === 1 ? (
                <form onSubmit={next} className="space-y-5">
                    <StepTitle icon={Building2} title="About your clinic" subtitle="This appears on the sign-in page, invoices and prescriptions. You can change it later in Settings." />
                    <Input label="Clinic name" required autoFocus placeholder="e.g. Sunrise Family Clinic" value={clinicName} onChange={e => setClinicName(e.target.value)} />

                    <fieldset>
                        <legend className="text-sm font-medium mb-2" style={{ color: 'rgba(44,44,44,0.8)' }}>Type of practice</legend>
                        <div className="grid sm:grid-cols-3 gap-3">
                            <PracticeCard selected={practice === 'general'} onSelect={() => setPractice('general')} icon={Stethoscope}
                                title="General" text="GPs, specialists, physiotherapy and most other clinics." />
                            <PracticeCard selected={practice === 'dental'} onSelect={() => setPractice('dental')} icon={Smile}
                                title="Dental" text="Adds a tooth chart to patient records and dental services." />
                            <PracticeCard selected={practice === 'ayurveda'} onSelect={() => setPractice('ayurveda')} icon={Leaf}
                                title="Ayurveda" text="Adds prakriti, vikriti and nadi pariksha to patient records." />
                        </div>
                    </fieldset>

                    <div className="grid sm:grid-cols-2 gap-4">
                        <Input label="Phone" placeholder="Clinic phone" value={phone} onChange={e => setPhone(e.target.value)} />
                        <div className="flex flex-col gap-1.5">
                            <label className="text-sm font-medium" style={{ color: 'rgba(44,44,44,0.8)' }} htmlFor="tz">Timezone</label>
                            <select id="tz" className="input-base" value={timezone} onChange={e => setTimezone(e.target.value)}>
                                {timezones.map(tz => <option key={tz} value={tz}>{tz}</option>)}
                            </select>
                        </div>
                    </div>
                    <Input label="Address" placeholder="Street, city, PIN" value={address} onChange={e => setAddress(e.target.value)} />

                    <fieldset>
                        <legend className="text-sm font-medium mb-2" style={{ color: 'rgba(44,44,44,0.8)' }}>Brand colour</legend>
                        <div className="flex flex-wrap gap-2">
                            {COLOURS.map(c => (
                                <button key={c.value} type="button" onClick={() => setColour(c.value)} aria-label={c.name} aria-pressed={colour === c.value}
                                    className="w-9 h-9 rounded-full flex items-center justify-center"
                                    style={{ background: c.value, outline: colour === c.value ? '3px solid var(--color-gold-400)' : 'none', outlineOffset: 2, border: 'none', cursor: 'pointer' }}>
                                    {colour === c.value && <Check className="w-4 h-4 text-white" />}
                                </button>
                            ))}
                        </div>
                    </fieldset>

                    {error && <Notice tone="error">{error}</Notice>}
                    <div className="flex justify-end">
                        <Button type="submit" variant="primary" icon={<ArrowRight className="w-4 h-4" />}>Continue</Button>
                    </div>
                </form>
            ) : (
                <form onSubmit={submit} className="space-y-5">
                    <StepTitle icon={UserRound} title="Owner account" subtitle="The owner is the first doctor. They can add staff and change every setting." />
                    <div className="grid sm:grid-cols-2 gap-4">
                        <Input label="Your name" required autoFocus placeholder="Dr. A. Kumar" value={ownerName} onChange={e => setOwnerName(e.target.value)} />
                        <Input label="Email" required type="email" autoComplete="email" placeholder="you@clinic.com" value={ownerEmail} onChange={e => setOwnerEmail(e.target.value)} />
                    </div>

                    {googleEnabled && (
                        <div className="flex gap-2 text-sm" role="radiogroup" aria-label="How you will sign in">
                            {(['password', 'google'] as const).map(m => (
                                <button key={m} type="button" role="radio" aria-checked={method === m} onClick={() => setMethod(m)}
                                    className="flex-1 rounded-lg px-3 py-2 font-medium"
                                    style={{ border: `1px solid ${method === m ? 'var(--color-forest-700)' : 'var(--color-warm-300)'}`, background: method === m ? 'var(--color-forest-50)' : 'white', color: 'var(--color-charcoal)', cursor: 'pointer' }}>
                                    {m === 'password' ? 'Email & password' : 'Google account'}
                                </button>
                            ))}
                        </div>
                    )}

                    {method === 'password' ? (
                        <div className="grid sm:grid-cols-2 gap-4">
                            <Input label="Password" required type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)}
                                hint="8+ characters with letters and a number" />
                            <Input label="Confirm password" required type="password" autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} />
                        </div>
                    ) : (
                        <Notice tone="info">After setup, sign in with Google using this email address.</Notice>
                    )}

                    <div className="grid sm:grid-cols-2 gap-4">
                        <Input label="Qualification" placeholder={practice === 'dental' ? 'e.g. BDS, MDS' : practice === 'ayurveda' ? 'e.g. BAMS, MD (Ayu)' : 'e.g. MBBS, MD'} value={qualification} onChange={e => setQualification(e.target.value)} hint="Printed on prescriptions" />
                        <Input label="Registration no." placeholder="Medical council reg. no." value={registration} onChange={e => setRegistration(e.target.value)} />
                    </div>

                    <label className="flex items-start gap-3 text-sm cursor-pointer">
                        <input type="checkbox" checked={starter} onChange={e => setStarter(e.target.checked)} className="mt-1" />
                        <span>Add a few starter services ({practice === 'dental' ? 'consultation, scaling, filling, RCT and more' : 'consultation, follow-up and more'}) so billing works straight away.
                            <span className="block text-xs" style={muted}>You can edit prices or remove them in Catalogue.</span></span>
                    </label>

                    {tokenRequired && (
                        <Input label="Setup code" required type="password" value={token} onChange={e => setToken(e.target.value)}
                            hint="The SETUP_TOKEN value from your environment variables" />
                    )}

                    {error && <Notice tone="error">{error}</Notice>}
                    <div className="flex justify-between">
                        <Button type="button" variant="ghost" onClick={() => { setError(null); setPart(1) }} icon={<ArrowLeft className="w-4 h-4" />}>Back</Button>
                        <Button type="submit" variant="primary" loading={busy} icon={<Check className="w-4 h-4" />}>Create clinic</Button>
                    </div>
                </form>
            )}
        </div>
    )
}

/* ─── Done ───────────────────────────────────────────────────────── */

function DoneStep() {
    return (
        <div className="card p-6 space-y-4 text-center">
            <CheckCircle2 className="w-10 h-10 mx-auto" style={{ color: 'var(--color-forest-700)' }} />
            <p className="text-sm" style={muted}>Setup is complete. Staff sign in with the accounts the owner creates in Settings → Staff.</p>
            <a href="/login" className="btn-primary inline-flex items-center gap-2" style={{ textDecoration: 'none' }}>Go to sign in <ArrowRight className="w-4 h-4" /></a>
        </div>
    )
}

/* ─── Small pieces ───────────────────────────────────────────────── */

function StepTitle({ icon: Icon, title, subtitle }: { icon: React.ElementType; title: string; subtitle: string }) {
    return (
        <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0" style={{ background: 'var(--color-forest-50)' }}>
                <Icon className="w-4.5 h-4.5" style={{ color: 'var(--color-forest-700)' }} />
            </div>
            <div>
                <h2 className="text-lg font-semibold" style={{ color: 'var(--color-charcoal)' }}>{title}</h2>
                <p className="text-sm mt-0.5" style={muted}>{subtitle}</p>
            </div>
        </div>
    )
}

function PracticeCard({ selected, onSelect, icon: Icon, title, text }: { selected: boolean; onSelect: () => void; icon: React.ElementType; title: string; text: string }) {
    return (
        <button type="button" onClick={onSelect} aria-pressed={selected} className="text-left rounded-xl p-4 transition-colors"
            style={{ border: `1.5px solid ${selected ? 'var(--color-forest-700)' : 'var(--color-warm-300)'}`, background: selected ? 'var(--color-forest-50)' : 'white', cursor: 'pointer' }}>
            <span className="flex items-center gap-2 font-semibold text-sm" style={{ color: 'var(--color-charcoal)' }}>
                <Icon className="w-4 h-4" style={{ color: 'var(--color-forest-700)' }} /> {title}
                {selected && <Check className="w-4 h-4 ml-auto" style={{ color: 'var(--color-forest-700)' }} />}
            </span>
            <span className="block text-xs mt-1" style={muted}>{text}</span>
        </button>
    )
}

function StatusDot({ ok, optional }: { ok: boolean; optional?: boolean }) {
    if (ok) return <span className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5" style={{ background: '#DCFCE7' }}><Check className="w-3.5 h-3.5" style={{ color: '#15803D' }} /></span>
    if (optional) return <span className="w-5 h-5 rounded-full shrink-0 mt-0.5" style={{ border: '1.5px dashed var(--color-warm-300)' }} aria-label="optional, not set" />
    return <span className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5" style={{ background: '#FEE2E2' }}><X className="w-3.5 h-3.5" style={{ color: '#B91C1C' }} /></span>
}

function Notice({ tone, children }: { tone: 'error' | 'info'; children: React.ReactNode }) {
    const error = tone === 'error'
    return (
        <div className="flex items-start gap-2 rounded-lg px-4 py-3 text-sm" role={error ? 'alert' : undefined}
            style={{ background: error ? '#FEF2F2' : 'var(--color-forest-50)', border: `1px solid ${error ? '#FCA5A5' : 'var(--color-forest-200)'}`, color: error ? '#B91C1C' : 'var(--color-forest-700)' }}>
            {error && <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />}
            <span>{children}</span>
        </div>
    )
}

function CodeBlock({ text }: { text: string }) {
    const [copied, setCopied] = useState(false)
    return (
        <div className="relative mt-2 rounded-lg px-3 py-2.5 pr-10 font-mono text-xs whitespace-pre-wrap break-all" style={{ background: '#1F2420', color: '#E8EDE9' }}>
            {text}
            <button type="button" aria-label="Copy" onClick={() => { navigator.clipboard?.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000) }}
                className="absolute right-2 top-2" style={{ background: 'none', border: 'none', color: '#E8EDE9', cursor: 'pointer' }}>
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            </button>
        </div>
    )
}

function CheckAgain() {
    const [busy, setBusy] = useState(false)
    return (
        <div className="flex justify-end pt-1">
            <Button type="button" variant="secondary" loading={busy} icon={<RefreshCw className="w-4 h-4" />}
                onClick={() => { setBusy(true); window.location.reload() }}>
                Check again
            </Button>
        </div>
    )
}
