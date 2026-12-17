'use client'
import Link from 'next/link'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { X, Save, Building2, User, Shield, Users2, PenTool, Upload, Palette, Sparkles } from 'lucide-react'
import { StaffManager } from './StaffManager'
import { PRODUCT_NAME, APP_VERSION } from '@/lib/product'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'

interface ClinicSettings {
    id: string
    clinic_name?: string
    address?: string
    phone?: string
    email?: string
    gst_number?: string
    bill_prefix?: string
    default_gst_rate?: number
    max_frontdesk_discount?: number
    doctor_qualification?: string
    doctor_registration?: string
    signature_url?: string
    tagline?: string | null
    logo_url?: string | null
    brand_primary_color?: string
    brand_accent_color?: string
    uhid_prefix?: string
    timezone?: string
    financial_year_start_month?: number
    invoice_footer?: string | null
    ai_enabled?: boolean
    practice_type?: string
}

const TIMEZONES = ['Asia/Kolkata', 'Asia/Dubai', 'Asia/Kathmandu', 'Asia/Dhaka', 'Asia/Colombo', 'Asia/Singapore', 'Europe/London', 'America/New_York', 'UTC']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

interface UserSession {
    userId: string
    role: string
    fullName: string
    email: string
    signatureUrl?: string
}

const gstRateOptions = [
    { value: '0', label: '0% (Nil)' },
    { value: '5', label: '5%' },
    { value: '12', label: '12%' },
    { value: '18', label: '18%' },
    { value: '28', label: '28%' },
]

function SectionHeader({ icon: Icon, title, subtitle }: { icon: React.ElementType; title: string; subtitle: string }) {
    return (
        <div className="flex items-center gap-3 mb-5">
            <div
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{ background: 'var(--color-forest-50)', border: '1px solid var(--color-forest-100)' }}
            >
                <Icon className="w-5 h-5" style={{ color: 'var(--color-forest-700)' }} />
            </div>
            <div>
                <h3 className="font-semibold text-sm" style={{ color: 'var(--color-charcoal)', fontFamily: 'var(--font-sans)' }}>{title}</h3>
                <p className="text-xs mt-0.5" style={{ color: 'rgba(44,44,44,0.5)', fontFamily: 'var(--font-sans)' }}>{subtitle}</p>
            </div>
        </div>
    )
}

export function SettingsClient({ settings, session }: { settings: ClinicSettings | null; session: UserSession }) {
    const router = useRouter()
    const isDoctor = session.role === 'doctor'

    // Clinic config form state
    const [clinicName, setClinicName] = useState(settings?.clinic_name ?? '')
    const [address, setAddress] = useState(settings?.address ?? '')
    const [phone, setPhone] = useState(settings?.phone ?? '')
    const [email, setEmail] = useState(settings?.email ?? '')
    const [gstNumber, setGstNumber] = useState(settings?.gst_number ?? '')
    const [billPrefix, setBillPrefix] = useState(settings?.bill_prefix ?? '')
    const [defaultGstRate, setDefaultGstRate] = useState(String(settings?.default_gst_rate ?? 18))
    const [maxDiscount, setMaxDiscount] = useState(String(settings?.max_frontdesk_discount ?? 10))
    const [doctorQualification, setDoctorQualification] = useState(settings?.doctor_qualification ?? '')
    const [doctorRegistration, setDoctorRegistration] = useState(settings?.doctor_registration ?? '')
    const [tagline, setTagline] = useState(settings?.tagline ?? '')
    const [logoUrl, setLogoUrl] = useState(settings?.logo_url ?? '')
    const [primaryColor, setPrimaryColor] = useState(settings?.brand_primary_color ?? '#1A3D2B')
    const [accentColor, setAccentColor] = useState(settings?.brand_accent_color ?? '#B8922A')
    const [uhidPrefix, setUhidPrefix] = useState(settings?.uhid_prefix ?? 'PT')
    const [timezone, setTimezone] = useState(settings?.timezone ?? 'Asia/Kolkata')
    const [fyStart, setFyStart] = useState(String(settings?.financial_year_start_month ?? 4))
    const [invoiceFooter, setInvoiceFooter] = useState(settings?.invoice_footer ?? '')
    const [aiEnabled, setAiEnabled] = useState(Boolean(settings?.ai_enabled))
    // Whether the server has a Gemini key; null while unknown.
    const [aiConfigured, setAiConfigured] = useState<boolean | null>(null)
    useEffect(() => {
        fetch('/api/ai/status').then(r => r.json())
            .then(j => setAiConfigured(Boolean(j.success && j.data?.configured)))
            .catch(() => setAiConfigured(null))
    }, [])
    const [practiceType, setPracticeType] = useState<'general' | 'ayurveda' | 'dental'>(settings?.practice_type === 'ayurveda' || settings?.practice_type === 'dental' ? settings.practice_type : 'general')

    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [toast, setToast] = useState<string | null>(null)

    function showToast(msg: string) {
        setToast(msg)
        setTimeout(() => setToast(null), 3500)
    }

    async function handleSaveClinic(e: React.FormEvent) {
        e.preventDefault()
        if (!isDoctor) return
        setSaving(true)
        setError(null)

        try {
            const res = await fetch('/api/settings', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                // Empty strings clear optional fields.
                body: JSON.stringify({
                    clinic_name: clinicName.trim() || undefined,
                    tagline,
                    address,
                    phone,
                    email: email.trim(),
                    gst_number: gstNumber.trim(),
                    logo_url: logoUrl.trim(),
                    bill_prefix: billPrefix.trim() || undefined,
                    uhid_prefix: uhidPrefix.trim() || undefined,
                    default_gst_rate: parseFloat(defaultGstRate),
                    max_frontdesk_discount: parseFloat(maxDiscount),
                    financial_year_start_month: parseInt(fyStart, 10),
                    timezone,
                    brand_primary_color: primaryColor,
                    brand_accent_color: accentColor,
                    invoice_footer: invoiceFooter,
                    ai_enabled: aiEnabled,
                    practice_type: practiceType,
                    doctor_qualification: doctorQualification,
                    doctor_registration: doctorRegistration,
                }),
            })
            const json = await res.json()
            if (!res.ok || !json.success) {
                setError(json.error?.message ?? 'Failed to save settings')
                return
            }
            showToast('Settings saved successfully!')
            router.refresh()
        } catch {
            setError('Network error. Please try again.')
        } finally {
            setSaving(false)
        }
    }

    // ── Signature canvas state ──────────────────
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const [isDrawing, setIsDrawing] = useState(false)
    const [signatureTab, setSignatureTab] = useState<'draw' | 'upload'>('draw')
    const [signaturePreview, setSignaturePreview] = useState<string | null>(session?.signatureUrl ?? settings?.signature_url ?? null)
    const [savingSignature, setSavingSignature] = useState(false)

    const initCanvas = useCallback(() => {
        const canvas = canvasRef.current
        if (!canvas) return
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.strokeStyle = '#1A3D2B'
        ctx.lineWidth = 2
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
    }, [])

    useEffect(() => {
        if (isDoctor && signatureTab === 'draw') initCanvas()
    }, [isDoctor, signatureTab, initCanvas])

    const getPos = (e: React.MouseEvent<HTMLCanvasElement>) => {
        const rect = canvasRef.current!.getBoundingClientRect()
        return { x: e.clientX - rect.left, y: e.clientY - rect.top }
    }
    const getTouchPos = (e: React.TouchEvent<HTMLCanvasElement>) => {
        const rect = canvasRef.current!.getBoundingClientRect()
        const t = e.touches[0]
        return { x: t.clientX - rect.left, y: t.clientY - rect.top }
    }
    const startDraw = (pos: { x: number; y: number }) => {
        const ctx = canvasRef.current?.getContext('2d')
        if (!ctx) return
        ctx.beginPath()
        ctx.moveTo(pos.x, pos.y)
        setIsDrawing(true)
    }
    const draw = (pos: { x: number; y: number }) => {
        if (!isDrawing) return
        const ctx = canvasRef.current?.getContext('2d')
        if (!ctx) return
        ctx.lineTo(pos.x, pos.y)
        ctx.stroke()
    }

    const clearCanvas = () => {
        const canvas = canvasRef.current
        if (!canvas) return
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
    }

    const handleSaveSignature = async () => {
        let dataUrl: string | null = null
        if (signatureTab === 'draw') {
            dataUrl = canvasRef.current?.toDataURL('image/png') ?? null
        }
        if (!dataUrl) { showToast('No signature to save'); return }

        setSavingSignature(true)
        try {
            const res = await fetch('/api/settings/signature', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ signature_data: dataUrl }),
            })
            const json = await res.json()
            if (!res.ok || !json.success) {
                showToast(json.error?.message ?? 'Failed to save signature')
                return
            }
            setSignaturePreview(json.data.signature_url)
            showToast('Signature saved successfully!')
        } catch {
            showToast('Network error. Please try again.')
        } finally {
            setSavingSignature(false)
        }
    }

    const handleUploadSignature = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return
        if (file.size > 2 * 1024 * 1024) { showToast('Image must be under 2MB'); return }
        const reader = new FileReader()
        reader.onload = async () => {
            const dataUrl = reader.result as string
            setSavingSignature(true)
            try {
                const res = await fetch('/api/settings/signature', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ signature_data: dataUrl }),
                })
                const json = await res.json()
                if (!res.ok || !json.success) {
                    showToast(json.error?.message ?? 'Failed to upload signature')
                    return
                }
                setSignaturePreview(json.data.signature_url)
                showToast('Signature uploaded successfully!')
            } catch {
                showToast('Network error. Please try again.')
            } finally {
                setSavingSignature(false)
            }
        }
        reader.readAsDataURL(file)
    }

    return (
        <div className="space-y-6">
            {/* Toast */}
            {toast && (
                <div
                    className="fixed bottom-6 right-6 z-50 px-5 py-3 rounded-xl shadow-lg flex items-center gap-3 animate-slide-up"
                    style={{ background: 'var(--color-forest-700)', color: 'white', fontFamily: 'var(--font-sans)', fontSize: '0.9rem' }}
                >
                    <span>{toast}</span>
                    <button onClick={() => setToast(null)}><X className="w-4 h-4 opacity-70" /></button>
                </div>
            )}

            {/* Profile (read-only) */}
            <div className="card p-6">
                <SectionHeader icon={User} title="Profile" subtitle="Your account information" />
                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <p className="text-xs font-medium mb-1" style={{ color: 'rgba(44,44,44,0.55)', fontFamily: 'var(--font-sans)' }}>Full Name</p>
                        <p className="text-sm font-medium" style={{ color: 'var(--color-charcoal)' }}>{session.fullName || '—'}</p>
                    </div>
                    <div>
                        <p className="text-xs font-medium mb-1" style={{ color: 'rgba(44,44,44,0.55)', fontFamily: 'var(--font-sans)' }}>Email</p>
                        <p className="text-sm font-medium" style={{ color: 'var(--color-charcoal)' }}>{session.email || '—'}</p>
                    </div>
                    <div>
                        <p className="text-xs font-medium mb-1" style={{ color: 'rgba(44,44,44,0.55)', fontFamily: 'var(--font-sans)' }}>Role</p>
                        <span
                            className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize"
                            style={{
                                background: session.role === 'doctor' ? 'var(--color-forest-50)' : 'var(--color-gold-50)',
                                color: session.role === 'doctor' ? 'var(--color-forest-700)' : 'var(--color-gold-600)',
                                border: `1px solid ${session.role === 'doctor' ? 'var(--color-forest-200)' : 'var(--color-gold-200)'}`,
                            }}
                        >
                            {session.role}
                        </span>
                    </div>
                </div>
            </div>

            {/* Clinic Configuration */}
            <div className="card p-6">
                <SectionHeader icon={Building2} title="Clinic Configuration" subtitle={isDoctor ? 'Edit clinic details, billing settings, and GST' : 'Clinic configuration (doctor access only)'} />
                <form onSubmit={handleSaveClinic} className="flex flex-col gap-4">
                    <div className="grid grid-cols-2 gap-4">
                        <Input
                            label="Clinic Name"
                            placeholder="Your clinic's name"
                            value={clinicName}
                            onChange={e => setClinicName(e.target.value)}
                            disabled={!isDoctor}
                        />
                        <Input
                            label="Bill Prefix"
                            placeholder="e.g. INV"
                            value={billPrefix}
                            onChange={e => setBillPrefix(e.target.value)}
                            disabled={!isDoctor}
                        />
                    </div>
                    <Input
                        label="Address"
                        placeholder="Clinic address"
                        value={address}
                        onChange={e => setAddress(e.target.value)}
                        disabled={!isDoctor}
                    />
                    <div className="grid grid-cols-2 gap-4">
                        <Input
                            label="Phone"
                            placeholder="+91 98765 43210"
                            value={phone}
                            onChange={e => setPhone(e.target.value)}
                            disabled={!isDoctor}
                        />
                        <Input
                            label="Email"
                            type="email"
                            placeholder="clinic@example.com"
                            value={email}
                            onChange={e => setEmail(e.target.value)}
                            disabled={!isDoctor}
                        />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <Input
                            label="GST Number (GSTIN)"
                            placeholder="e.g. 29ABCDE1234F1Z5"
                            value={gstNumber}
                            onChange={e => setGstNumber(e.target.value)}
                            disabled={!isDoctor}
                        />
                        <Select
                            label="Default GST Rate"
                            options={gstRateOptions}
                            value={defaultGstRate}
                            onChange={e => setDefaultGstRate(e.target.value)}
                            disabled={!isDoctor}
                        />
                    </div>
                    <Input
                        label="Max Frontdesk Discount (%)"
                        type="number" min="0" max="100"
                        placeholder="e.g. 10"
                        value={maxDiscount}
                        onChange={e => setMaxDiscount(e.target.value)}
                        disabled={!isDoctor}
                        hint="Maximum discount % that frontdesk staff can apply on bills"
                    />

                    <div className="grid grid-cols-2 gap-4">
                        <Input
                            label="Doctor Qualification"
                            placeholder="e.g. MBBS, MD (General Medicine)"
                            value={doctorQualification}
                            onChange={e => setDoctorQualification(e.target.value)}
                            disabled={!isDoctor}
                            hint="Printed on prescriptions"
                        />
                        <Input
                            label="Doctor Registration No."
                            placeholder="e.g. RAJ-12345"
                            value={doctorRegistration}
                            onChange={e => setDoctorRegistration(e.target.value)}
                            disabled={!isDoctor}
                            hint="Medical council registration"
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <Input
                            label="Patient ID Prefix"
                            placeholder="e.g. PT"
                            value={uhidPrefix}
                            onChange={e => setUhidPrefix(e.target.value.toUpperCase())}
                            disabled={!isDoctor}
                            hint="New patient IDs look like PT-2026-00001"
                        />
                        <Select
                            label="Financial Year Starts"
                            options={MONTHS.map((m, i) => ({ value: String(i + 1), label: m }))}
                            value={fyStart}
                            onChange={e => setFyStart(e.target.value)}
                            disabled={!isDoctor}
                        />
                    </div>
                    <Select
                        label="Timezone"
                        options={TIMEZONES.map(t => ({ value: t, label: t }))}
                        value={timezone}
                        onChange={e => setTimezone(e.target.value)}
                        disabled={!isDoctor}
                    />

                    {/* Branding */}
                    <div className="pt-2" style={{ borderTop: '1px solid var(--color-warm-200)' }}>
                        <div className="flex items-center gap-2 mb-3 mt-3">
                            <Palette className="w-4 h-4" style={{ color: 'var(--color-forest-700)' }} />
                            <p className="text-sm font-semibold">Branding</p>
                        </div>
                        <div className="flex flex-col gap-4">
                            <Input label="Tagline" placeholder="e.g. Family & Wellness Clinic" value={tagline}
                                onChange={e => setTagline(e.target.value)} disabled={!isDoctor} hint="Shown under the clinic name" />
                            <Input label="Logo URL" placeholder="https://…/logo.png" value={logoUrl}
                                onChange={e => setLogoUrl(e.target.value)} disabled={!isDoctor} hint="Square PNG or SVG, shown on screens and invoices" />
                            <div className="grid grid-cols-2 gap-4">
                                {([['Primary colour', primaryColor, setPrimaryColor], ['Accent colour', accentColor, setAccentColor]] as const).map(([label, value, set]) => (
                                    <label key={label} className="flex flex-col gap-1.5 text-xs font-medium" style={{ color: 'rgba(44,44,44,0.6)' }}>
                                        {label}
                                        <span className="flex items-center gap-2">
                                            <input type="color" value={value} onChange={e => set(e.target.value.toUpperCase())} disabled={!isDoctor}
                                                style={{ width: 40, height: 36, border: 'none', background: 'none', padding: 0 }} />
                                            <input className="input-base flex-1" value={value} onChange={e => set(e.target.value)} disabled={!isDoctor}
                                                style={{ fontFamily: 'var(--font-mono)' }} />
                                        </span>
                                    </label>
                                ))}
                            </div>
                            <Input label="Invoice footer" placeholder="e.g. Goods once sold will not be taken back." value={invoiceFooter}
                                onChange={e => setInvoiceFooter(e.target.value)} disabled={!isDoctor} />
                        </div>
                    </div>

                    {/* Practice type */}
                    <div className="pt-3" style={{ borderTop: '1px solid var(--color-warm-200)' }}>
                        <label className="text-sm font-semibold block mb-1" htmlFor="practice-type">Type of practice</label>
                        <select id="practice-type" className="input-base" value={practiceType} disabled={!isDoctor}
                            onChange={e => setPracticeType(e.target.value as 'general' | 'ayurveda' | 'dental')}>
                            <option value="general">General practice</option>
                            <option value="dental">Dental (adds tooth chart)</option>
                            <option value="ayurveda">Ayurveda (adds prakriti, vikriti, nadi pariksha)</option>
                        </select>
                        <p className="text-xs mt-1" style={{ color: 'rgba(44,44,44,0.55)' }}>
                            Switching never deletes data: fields for other practice types are just hidden.
                        </p>
                    </div>

                    {/* AI */}
                    <div className="pt-3" style={{ borderTop: '1px solid var(--color-warm-200)' }}>
                        <label className="flex items-start gap-3 cursor-pointer">
                            <input type="checkbox" checked={aiEnabled} onChange={e => setAiEnabled(e.target.checked)} disabled={!isDoctor} className="mt-1" />
                            <span>
                                <span className="flex items-center gap-1.5 text-sm font-semibold">
                                    <Sparkles className="w-4 h-4" style={{ color: 'var(--color-gold-500)' }} /> AI assistant
                                </span>
                                <span className="block text-xs mt-0.5" style={{ color: 'rgba(44,44,44,0.55)' }}>
                                    Note writing, patient history recaps, prescription-to-bill matching and questions about your
                                    clinic&apos;s numbers. Clinical text is sent to Google Gemini for processing when a feature is used;
                                    patient names, phone numbers and IDs are not sent. Turn off to disable all AI features.
                                </span>
                                {aiConfigured === false && (
                                    <span className="block text-xs mt-1.5 px-2.5 py-1.5 rounded-md" style={{ background: 'var(--color-warm-100)', color: 'rgba(44,44,44,0.75)' }}>
                                        No AI key is set on the server, so AI stays off even when ticked. Add <code>GEMINI_API_KEY</code> to
                                        the environment and redeploy to use it.
                                    </span>
                                )}
                            </span>
                        </label>
                    </div>

                    {error && (
                        <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
                            {error}
                        </p>
                    )}

                    {isDoctor && (
                        <div className="flex justify-end pt-1">
                            <Button type="submit" variant="primary" loading={saving} icon={<Save className="w-4 h-4" />}>
                                {saving ? 'Saving...' : 'Save Changes'}
                            </Button>
                        </div>
                    )}

                    {!isDoctor && (
                        <p className="text-xs" style={{ color: 'rgba(44,44,44,0.4)', fontFamily: 'var(--font-sans)' }}>
                            Only the doctor can edit clinic settings.
                        </p>
                    )}
                </form>
            </div>

            {/* Doctor Signature (doctor only) */}
            {isDoctor && (
                <div className="card p-6">
                    <SectionHeader icon={PenTool} title="Doctor Signature" subtitle="Signature for prescriptions and documents" />

                    {/* Existing preview */}
                    {signaturePreview && (
                        <div className="mb-4">
                            <p className="text-xs font-medium mb-2" style={{ color: 'rgba(44,44,44,0.55)', fontFamily: 'var(--font-sans)' }}>Current Signature</p>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={signaturePreview} alt="Doctor Signature" className="h-16 rounded-lg" style={{ border: '1px solid var(--color-warm-200)', background: 'white', padding: 8 }} />
                        </div>
                    )}

                    {/* Tab toggle */}
                    <div className="flex gap-2 mb-3">
                        {(['draw', 'upload'] as const).map(tab => (
                            <button
                                key={tab}
                                onClick={() => setSignatureTab(tab)}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
                                style={{
                                    background: signatureTab === tab ? 'var(--color-forest-50)' : 'transparent',
                                    color: signatureTab === tab ? 'var(--color-forest-700)' : 'rgba(44,44,44,0.5)',
                                    border: signatureTab === tab ? '1px solid var(--color-forest-200)' : '1px solid var(--color-warm-200)',
                                    cursor: 'pointer', fontFamily: 'var(--font-sans)',
                                }}
                            >
                                {tab === 'draw' ? <><PenTool className="w-3 h-3" /> Draw</> : <><Upload className="w-3 h-3" /> Upload</>}
                            </button>
                        ))}
                    </div>

                    {signatureTab === 'draw' ? (
                        <div>
                            <canvas
                                ref={canvasRef}
                                width={400}
                                height={150}
                                className="rounded-xl w-full"
                                style={{ border: '1px solid var(--color-warm-300)', cursor: 'crosshair', maxWidth: 400, touchAction: 'none' }}
                                onMouseDown={e => startDraw(getPos(e))}
                                onMouseMove={e => draw(getPos(e))}
                                onMouseUp={() => setIsDrawing(false)}
                                onMouseLeave={() => setIsDrawing(false)}
                                onTouchStart={e => { e.preventDefault(); startDraw(getTouchPos(e)) }}
                                onTouchMove={e => { e.preventDefault(); draw(getTouchPos(e)) }}
                                onTouchEnd={() => setIsDrawing(false)}
                            />
                            <div className="flex gap-3 mt-3">
                                <button
                                    onClick={clearCanvas}
                                    className="text-xs px-3 py-1.5 rounded-lg"
                                    style={{ border: '1px solid var(--color-warm-300)', background: 'white', cursor: 'pointer', fontFamily: 'var(--font-sans)' }}
                                >
                                    Clear
                                </button>
                                <Button variant="primary" size="sm" loading={savingSignature} onClick={handleSaveSignature} icon={<Save className="w-3.5 h-3.5" />}>
                                    Save Signature
                                </Button>
                            </div>
                        </div>
                    ) : (
                        <div>
                            <label
                                className="flex flex-col items-center justify-center gap-2 py-8 rounded-xl cursor-pointer transition-colors"
                                style={{ border: '2px dashed var(--color-warm-300)', background: 'var(--color-warm-50)' }}
                            >
                                <Upload className="w-6 h-6" style={{ color: 'rgba(44,44,44,0.3)' }} />
                                <span className="text-sm" style={{ color: 'rgba(44,44,44,0.5)', fontFamily: 'var(--font-sans)' }}>
                                    {savingSignature ? 'Uploading…' : 'Click to upload signature image (PNG, JPG, max 2MB)'}
                                </span>
                                <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleUploadSignature} />
                            </label>
                        </div>
                    )}
                </div>
            )}

            {/* Security */}
            <div className="card p-6">
                <SectionHeader icon={Shield} title="Password & sign-in" subtitle="Change your password or set one up" />
                <Link href="/account" className="btn-secondary inline-flex items-center gap-2 text-sm" style={{ textDecoration: 'none' }}>
                    Open my account
                </Link>
            </div>

            {/* Staff access (doctor only) */}
            {isDoctor && (
                <div className="card p-6">
                    <SectionHeader icon={Users2} title="Staff Access" subtitle="Add staff, approve sign-ins, set passwords and roles" />
                    <StaffManager currentUserId={session.userId} />
                </div>
            )}

            {/* Version */}
            <div className="text-center pb-2">
                <p className="text-xs" style={{ color: 'rgba(44,44,44,0.3)', fontFamily: 'var(--font-mono)' }}>
                    {PRODUCT_NAME} v{APP_VERSION}
                </p>
            </div>
        </div>
    )
}
