'use client'
import { useClinic } from '@/components/clinic/ClinicContext'
import { useState, useEffect, useCallback, useRef } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import {
    ArrowLeft, Plus, Trash2, Save, Printer,
    Clock, Stethoscope, Pill, Salad, Moon, Calendar, CheckCircle,
    Loader2, AlertTriangle, ArrowRight, ClipboardList, FileText, Search
} from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { useToast } from '@/components/ui/Toast'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { PrintPreviewModal } from '@/components/print/PrintPreviewModal'
import { AIAssistButton } from '@/components/ai/AIAssistButton'
import { PatientRecapCard } from '@/components/ai/PatientRecapCard'
import { PrescriptionPrintA4 } from '@/components/print/PrescriptionPrintA4'
import { AutoResizeTextarea } from '@/components/ui/AutoResizeTextarea'
import type { PrescriptionPrintData, ClinicInfo } from '@/components/print/PrescriptionPrintA4'

/* ─── Types ─────────────────────────────────────────────────────────── */
interface MedicineItem {
    medicine_id?: string | null
    name: string
    type?: 'ayurvedic' | 'general'
    dosage?: string
    frequency?: string
    duration?: string
    instructions?: string
}

interface Visit {
    id: string
    patient_id: string
    visit_date: string
    visit_time?: string
    visit_type: string
    chief_complaint?: string
    current_symptoms?: string
    doctor_notes?: string
    status: string
    patients?: { full_name: string; uhid: string; date_of_birth?: string; gender?: string }
}

interface Prescription {
    medicines: MedicineItem[]
    treatment_notes?: string
    diet_advice?: string
    lifestyle_advice?: string
    follow_up_notes?: string
}

const EMPTY_PRESCRIPTION: Prescription = {
    medicines: [],
    treatment_notes: '',
    diet_advice: '',
    lifestyle_advice: '',
    follow_up_notes: '',
}

const EMPTY_MEDICINE: MedicineItem = { name: '', dosage: '', frequency: '', duration: '', instructions: '' }

const FREQ_OPTIONS = ['Once daily', 'Twice daily', 'Thrice daily', 'Morning & Night', 'Before food', 'After food', 'As needed']
const DUR_OPTIONS = ['7 days', '10 days', '14 days', '21 days', '30 days', '45 days', '60 days', '90 days']

/* ─── Helpers ────────────────────────────────────────────────────────── */
function calcAge(dob?: string): number | undefined {
    if (!dob) return undefined
    const birth = new Date(dob)
    const now = new Date()
    let age = now.getFullYear() - birth.getFullYear()
    const m = now.getMonth() - birth.getMonth()
    if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age--
    return age
}
function fmtDate(d: string) {
    return new Date(d).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}
function statusVariant(s: string): 'green' | 'gold' | 'gray' | 'red' {
    if (s === 'completed') return 'green'
    if (s === 'with_doctor') return 'gold'
    if (s === 'waiting') return 'gray'
    return 'red'
}
function statusLabel(s: string) {
    return s === 'with_doctor' ? 'With Doctor' : s.charAt(0).toUpperCase() + s.slice(1)
}

/* ─── Page ───────────────────────────────────────────────────────────── */
export default function VisitDetailPage() {
    const { practiceType } = useClinic()
    const { id } = useParams<{ id: string }>()
    const router = useRouter()
    const { toast } = useToast()

    const [visit, setVisit] = useState<Visit | null>(null)
    const [prescription, setPrescription] = useState<Prescription>(EMPTY_PRESCRIPTION)
    const [isDoctor, setIsDoctor] = useState(false)
    const [userRole, setUserRole] = useState<string>('frontdesk')
    const [saving, setSaving] = useState(false)
    const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
    const [completing, setCompleting] = useState(false)
    const [showCompleteModal, setShowCompleteModal] = useState(false)
    const [visitCompleted, setVisitCompleted] = useState(false)
    const [showPrint, setShowPrint] = useState(false)
    const [clinicInfo, setClinicInfo] = useState<ClinicInfo>({ clinic_name: '' })
    const [doctorCredentials, setDoctorCredentials] = useState<{ qualification?: string; registration?: string }>({})
    const [doctorName, setDoctorName] = useState<string>('')
    const [doctorSignatureUrl, setDoctorSignatureUrl] = useState<string | null>(null)
    const [catalogue, setCatalogue] = useState<Array<{ name: string }>>([])
    const [loading, setLoading] = useState(true)
    const autoNavTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

    // Clinical notes state (visit-level fields, not prescription)
    const [chiefComplaint, setChiefComplaint] = useState('')
    const [currentSymptoms, setCurrentSymptoms] = useState('')
    const [doctorNotes, setDoctorNotes] = useState('')

    const load = useCallback(async () => {
        setLoading(true)
        const [sessionRes, visitRes, prescRes, settingsRes] = await Promise.all([
            fetch('/api/auth/session'),
            fetch(`/api/visits/${id}`),
            fetch(`/api/visits/${id}/prescription`),
            fetch('/api/settings'),
            fetch('/api/catalogue?per_page=200'),
        ])

        const session = await sessionRes.json()
        const role = session?.data?.role ?? 'frontdesk'
        setIsDoctor(role === 'doctor')
        setUserRole(role)
        setDoctorName(session?.data?.fullName ?? '')
        setDoctorSignatureUrl(session?.data?.signatureUrl ?? null)

        if (!visitRes.ok) { router.replace('/patients'); return }
        const visitJson = await visitRes.json()
        setVisit(visitJson.data)
        // Initialise clinical notes from visit data
        if (visitJson.data) {
            setChiefComplaint(visitJson.data.chief_complaint ?? '')
            setCurrentSymptoms(visitJson.data.current_symptoms ?? '')
            setDoctorNotes(visitJson.data.doctor_notes ?? '')
        }

        const prescJson = await prescRes.json()
        if (prescJson.success && prescJson.data) {
            setPrescription({
                medicines: prescJson.data.medicines ?? [],
                treatment_notes: prescJson.data.treatment_notes ?? '',
                diet_advice: prescJson.data.diet_advice ?? '',
                lifestyle_advice: prescJson.data.lifestyle_advice ?? '',
                follow_up_notes: prescJson.data.follow_up_notes ?? '',
            })
        }

        const settingsJson = await settingsRes.json()
        if (settingsJson.success && settingsJson.data) {
            setClinicInfo({
                clinic_name: settingsJson.data.clinic_name ?? '',
                address: settingsJson.data.address,
                phone: settingsJson.data.phone,
                gst_number: settingsJson.data.gst_number,
            })
            setDoctorCredentials({
                qualification: settingsJson.data.doctor_qualification || undefined,
                registration: settingsJson.data.doctor_registration || undefined,
            })
        }

        // Medicine list for prescription autocomplete (optional).
        try {
            const catRes = await fetch('/api/catalogue?per_page=200')
            const catJson = await catRes.json()
            if (catJson.success && catJson.data) {
                // Filter only medicines
                setCatalogue(catJson.data.filter((item: { item_type: string }) => item.item_type === 'medicine'))
            }
        } catch { /* silent — catalogue is optional for medicine autocomplete */ }

        setLoading(false)
    }, [id, router])

    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount
    useEffect(() => { load() }, [load])

    const savePrescription = async () => {
        setSaving(true)
        setSaveStatus('saving')

        // Save clinical notes to visits table + prescription in parallel
        const [visitRes, prescRes] = await Promise.all([
            fetch(`/api/visits/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    chief_complaint: chiefComplaint || undefined,
                    current_symptoms: currentSymptoms || undefined,
                    doctor_notes: doctorNotes || undefined,
                }),
            }),
            fetch(`/api/visits/${id}/prescription`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(prescription),
            }),
        ])

        setSaving(false)
        if (visitRes.ok && prescRes.ok) {
            setSaveStatus('saved')
            toast('success', 'Prescription saved')
            setTimeout(() => setSaveStatus('idle'), 3000)
        } else {
            setSaveStatus('error')
            toast('error', 'Failed to save — please retry')
        }
    }

    const completeVisit = async () => {
        setShowCompleteModal(false)
        setCompleting(true)
        // First save prescription + clinical notes, then mark visit completed
        await fetch(`/api/visits/${id}/prescription`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(prescription),
        })
        // Save clinical notes + complete in one call
        const res = await fetch(`/api/visits/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                status: 'completed',
                chief_complaint: chiefComplaint || undefined,
                current_symptoms: currentSymptoms || undefined,
                doctor_notes: doctorNotes || undefined,
            }),
        })
        setCompleting(false)
        if (res.ok) {
            toast('success', 'Visit completed & prescription saved')
            setVisit(v => v ? { ...v, status: 'completed' } : v)
            setVisitCompleted(true)
            // Auto-navigate to queue after 10 seconds
            autoNavTimerRef.current = setTimeout(() => {
                router.push(userRole === 'doctor' ? '/doctor/queue' : '/frontdesk/queue')
            }, 10000)
        } else {
            toast('error', 'Failed to complete visit')
        }
    }

    // Cleanup auto-nav timer
    useEffect(() => {
        return () => {
            if (autoNavTimerRef.current) clearTimeout(autoNavTimerRef.current)
        }
    }, [])

    // Medicine helpers
    const addMedicine = () => setPrescription(p => ({ ...p, medicines: [...p.medicines, { ...EMPTY_MEDICINE }] }))
    const updateMedicine = (i: number, field: keyof MedicineItem, value: string) => {
        setPrescription(p => {
            const meds = [...p.medicines]
            meds[i] = { ...meds[i], [field]: value }
            return { ...p, medicines: meds }
        })
    }
    const removeMedicine = (i: number) => setPrescription(p => ({ ...p, medicines: p.medicines.filter((_, idx) => idx !== i) }))

    if (loading) {
        return (
            <>
                <div className="flex items-center gap-3 mb-6">
                    <div className="skeleton h-4 w-20" />
                </div>
                <div className="card p-6 space-y-3">
                    <div className="skeleton h-8 w-48" />
                    <div className="skeleton h-4 w-32" />
                </div>
            </>
        )
    }

    if (!visit) return null

    // Build prescription data for print
    const printData: PrescriptionPrintData = {
        visit_id: id,
        visit_date: visit.visit_date,
        chief_complaint: visit.chief_complaint ?? '',
        medicines: prescription.medicines.map(m => ({ ...m, medicine_id: m.medicine_id ?? undefined })),
        treatment_notes: prescription.treatment_notes,
        diet_advice: prescription.diet_advice,
        lifestyle_advice: prescription.lifestyle_advice,
        follow_up_notes: prescription.follow_up_notes,
        patient: {
            full_name: visit.patients?.full_name ?? '',
            uhid: visit.patients?.uhid ?? '',
            phone: '',
            date_of_birth: visit.patients?.date_of_birth ?? '',
            gender: visit.patients?.gender ?? '',
        },
        doctor: { full_name: doctorName, signature_url: doctorSignatureUrl ?? undefined, qualification: doctorCredentials.qualification, registration_number: doctorCredentials.registration },
    }

    const canEdit = isDoctor && visit.status !== 'cancelled'

    // AI context for the current patient
    const aiContext = {
        patient_age: calcAge(visit.patients?.date_of_birth),
        patient_gender: visit.patients?.gender ?? undefined,
        patient_id: visit.patient_id,
    }

    // Show success state after completion
    if (visitCompleted) {
        return (
            <div className="animate-fade-in max-w-lg mx-auto mt-20 text-center">
                <div className="w-20 h-20 rounded-full mx-auto mb-6 flex items-center justify-center" style={{ background: 'var(--color-forest-50)' }}>
                    <CheckCircle className="w-10 h-10" style={{ color: 'var(--color-forest-600)' }} />
                </div>
                <h2 className="text-2xl font-semibold mb-2" style={{ fontFamily: 'var(--font-display)', color: 'var(--color-forest-700)' }}>
                    Visit Complete
                </h2>
                <p className="text-sm mb-8" style={{ color: 'rgba(44,44,44,0.5)' }}>
                    All notes and prescription have been saved for {visit.patients?.full_name}.
                </p>
                <div className="flex gap-3 justify-center">
                    <Button variant="gold" onClick={() => {
                        if (autoNavTimerRef.current) clearTimeout(autoNavTimerRef.current)
                        router.push(userRole === 'doctor' ? '/doctor/queue' : '/frontdesk/queue')
                    }} icon={<ArrowLeft className="w-4 h-4" />}>
                        Back to Queue
                    </Button>
                    <Button variant="secondary" onClick={() => {
                        if (autoNavTimerRef.current) clearTimeout(autoNavTimerRef.current)
                        router.push(`/billing/new?patient_id=${visit.patient_id}&visit_id=${visit.id}`)
                    }} icon={<ArrowRight className="w-4 h-4" />}>
                        Create Bill for {visit.patients?.full_name?.split(' ')[0]}
                    </Button>
                </div>
                <p className="text-xs mt-6" style={{ color: 'rgba(44,44,44,0.3)' }}>Returning to queue in a few seconds…</p>
            </div>
        )
    }

    return (
        <div className="animate-fade-in max-w-4xl">
            {/* Header */}
            <div className="flex items-start justify-between mb-6">
                <div className="flex items-center gap-3">
                    <Link href={`/patients/${visit.patient_id}`} style={{ color: 'rgba(44,44,44,0.5)', display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.85rem', textDecoration: 'none', fontFamily: 'var(--font-sans)' }}>
                        <ArrowLeft className="w-4 h-4" /> Back to Patient
                    </Link>
                </div>
                <div className="flex gap-2">
                    <button
                        onClick={() => setShowPrint(true)}
                        style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 8, border: '1px solid var(--color-warm-300)', background: 'white', cursor: 'pointer', fontFamily: 'var(--font-sans)', fontSize: '0.85rem' }}
                    >
                        <Printer className="w-4 h-4" /> Print Rx
                    </button>
                    {canEdit && (
                        <>
                            <button
                                onClick={savePrescription}
                                disabled={saving}
                                style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 16px', borderRadius: 8, border: 'none', background: 'var(--color-forest-700)', color: 'white', cursor: saving ? 'wait' : 'pointer', fontFamily: 'var(--font-sans)', fontSize: '0.85rem', fontWeight: 500 }}
                            >
                                <Save className="w-4 h-4" /> {saving ? 'Saving…' : 'Save'}
                            </button>
                            {/* Save status indicator */}
                            {saveStatus === 'saving' && (
                                <span className="flex items-center gap-1.5 text-xs" style={{ color: 'rgba(44,44,44,0.5)', fontFamily: 'var(--font-sans)' }}>
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving…
                                </span>
                            )}
                            {saveStatus === 'saved' && (
                                <span className="flex items-center gap-1.5 text-xs animate-fade-in" style={{ color: 'var(--color-forest-600)', fontFamily: 'var(--font-sans)' }}>
                                    <CheckCircle className="w-3.5 h-3.5" /> Saved
                                </span>
                            )}
                            {saveStatus === 'error' && (
                                <button
                                    onClick={savePrescription}
                                    className="flex items-center gap-1.5 text-xs"
                                    style={{ color: 'var(--color-gold-600)', fontFamily: 'var(--font-sans)', background: 'none', border: 'none', cursor: 'pointer' }}
                                >
                                    <AlertTriangle className="w-3.5 h-3.5" /> Save failed — retry
                                </button>
                            )}
                            {visit.status !== 'completed' && (
                                <button
                                    onClick={() => setShowCompleteModal(true)}
                                    disabled={completing}
                                    style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 16px', borderRadius: 8, border: 'none', background: '#166534', color: 'white', cursor: completing ? 'wait' : 'pointer', fontFamily: 'var(--font-sans)', fontSize: '0.85rem', fontWeight: 500 }}
                                >
                                    <CheckCircle className="w-4 h-4" /> {completing ? 'Completing…' : 'Save & Complete'}
                                </button>
                            )}
                        </>
                    )}
                </div>
            </div>

            {/* Visit summary card */}
            <div className="card p-5 mb-5 flex items-start justify-between gap-4">
                <div>
                    <div className="flex items-center gap-3 mb-1">
                        <h1 className="section-title" style={{ margin: 0 }}>
                            {visit.patients?.full_name ?? 'Visit Detail'}
                        </h1>
                        <Badge variant={statusVariant(visit.status)}>{statusLabel(visit.status)}</Badge>
                    </div>
                    <p className="text-sm" style={{ color: 'rgba(44,44,44,0.5)', fontFamily: 'var(--font-sans)' }}>
                        <span className="uhid">{visit.patients?.uhid}</span>
                        &nbsp;·&nbsp;
                        <Clock className="w-3.5 h-3.5 inline" style={{ marginBottom: 1 }} />
                        &nbsp;{fmtDate(visit.visit_date)}{visit.visit_time ? ` · ${visit.visit_time}` : ''}
                    </p>
                    {visit.chief_complaint && (
                        <p className="text-sm mt-2 flex items-start gap-2" style={{ color: 'rgba(44,44,44,0.7)', fontFamily: 'var(--font-sans)', maxWidth: 500 }}>
                            <Stethoscope className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--color-forest-600)' }} />
                            {visit.chief_complaint}
                        </p>
                    )}
                </div>
                <span className="text-xs px-2 py-1 rounded" style={{ background: 'var(--color-warm-100)', color: 'rgba(44,44,44,0.5)', fontFamily: 'var(--font-sans)', textTransform: 'capitalize', whiteSpace: 'nowrap' }}>
                    {visit.visit_type}
                </span>
            </div>

            {userRole === 'doctor' && <PatientRecapCard patientId={visit.patient_id} />}

            {/* ── Clinical Notes ──────────────────────────────── */}
            <div className="card mb-5 p-5">
                <div className="flex items-center gap-2 mb-4">
                    <ClipboardList className="w-4 h-4" style={{ color: 'var(--color-forest-600)' }} />
                    <h2 className="font-semibold text-sm" style={{ fontFamily: 'var(--font-display)', color: 'var(--color-forest-700)' }}>Clinical Notes</h2>
                </div>

                {/* Chief Complaint */}
                <div className="mb-4">
                    <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-medium" style={{ color: 'rgba(44,44,44,0.55)', fontFamily: 'var(--font-sans)' }}>Chief Complaint</label>
                        {canEdit && (
                            <AIAssistButton
                                value={chiefComplaint}
                                mode="chief_complaint"
                                onAccept={(text) => setChiefComplaint(text)}
                                context={aiContext}
                            />
                        )}
                    </div>
                    {canEdit ? (
                        <input
                            className="input-base w-full text-sm"
                            placeholder="e.g. knee pain, fever, digestive issues"
                            value={chiefComplaint}
                            onChange={e => setChiefComplaint(e.target.value)}
                        />
                    ) : (
                        <p className="text-sm" style={{ color: chiefComplaint ? 'var(--color-charcoal)' : 'rgba(44,44,44,0.35)', fontFamily: 'var(--font-sans)' }}>
                            {chiefComplaint || 'No chief complaint recorded.'}
                        </p>
                    )}
                </div>

                {/* Current Symptoms */}
                <div className="mb-4">
                    <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-medium flex items-center gap-1.5" style={{ color: 'rgba(44,44,44,0.55)', fontFamily: 'var(--font-sans)' }}>
                            <Search className="w-3 h-3" /> Current Symptoms
                        </label>
                        {canEdit && (
                            <AIAssistButton
                                value={currentSymptoms}
                                mode="symptoms"
                                onAccept={(text) => setCurrentSymptoms(text)}
                                context={aiContext}
                            />
                        )}
                    </div>
                    {canEdit ? (
                        <AutoResizeTextarea
                            minRows={2}
                            placeholder="Describe presenting symptoms, onset, duration, aggravating/relieving factors..."
                            value={currentSymptoms}
                            onChange={e => setCurrentSymptoms(e.target.value)}
                        />
                    ) : (
                        <p className="text-sm whitespace-pre-wrap" style={{ color: currentSymptoms ? 'var(--color-charcoal)' : 'rgba(44,44,44,0.35)', fontFamily: 'var(--font-sans)' }}>
                            {currentSymptoms || 'No symptoms recorded.'}
                        </p>
                    )}
                </div>

                {/* Clinical Assessment / Doctor Notes */}
                <div>
                    <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-medium flex items-center gap-1.5" style={{ color: 'rgba(44,44,44,0.55)', fontFamily: 'var(--font-sans)' }}>
                            <FileText className="w-3 h-3" /> Clinical Assessment
                        </label>
                        {canEdit && (
                            <AIAssistButton
                                value={doctorNotes}
                                mode="doctor_notes"
                                onAccept={(text) => setDoctorNotes(text)}
                                context={aiContext}
                            />
                        )}
                    </div>
                    {canEdit ? (
                        <AutoResizeTextarea
                            minRows={3}
                            placeholder={practiceType === "ayurveda" ? "Examination findings, Ayurvedic assessment, dosha imbalance, clinical impression..." : practiceType === "dental" ? "Extra-/intra-oral findings, teeth involved (e.g. 36 deep caries), periodontal status, X-ray findings..." : "Examination findings, assessment, provisional diagnosis, clinical impression..."}
                            value={doctorNotes}
                            onChange={e => setDoctorNotes(e.target.value)}
                        />
                    ) : (
                        <p className="text-sm whitespace-pre-wrap" style={{ color: doctorNotes ? 'var(--color-charcoal)' : 'rgba(44,44,44,0.35)', fontFamily: 'var(--font-sans)' }}>
                            {doctorNotes || 'No clinical assessment recorded.'}
                        </p>
                    )}
                </div>
            </div>

            {/* ── Medicines ──────────────────────────────────────── */}
            <div className="card mb-5 overflow-hidden">
                <div className="px-5 py-4 flex items-center justify-between" style={{ borderBottom: '1px solid var(--color-warm-200)', background: 'var(--color-warm-50)' }}>
                    <div className="flex items-center gap-2">
                        <Pill className="w-4 h-4" style={{ color: 'var(--color-forest-600)' }} />
                        <h2 className="font-semibold text-sm" style={{ fontFamily: 'var(--font-display)', color: 'var(--color-forest-700)' }}>Medicines</h2>
                    </div>
                    {canEdit && (
                        <button
                            onClick={addMedicine}
                            style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '5px 12px', borderRadius: 7, border: '1px solid var(--color-warm-300)', background: 'white', cursor: 'pointer', fontFamily: 'var(--font-sans)', fontSize: '0.8rem' }}
                        >
                            <Plus className="w-3.5 h-3.5" /> Add Medicine
                        </button>
                    )}
                </div>

                <datalist id="medicine-catalogue">
                    {catalogue.map((med, idx) => (
                        <option key={idx} value={med.name} />
                    ))}
                </datalist>

                {prescription.medicines.length === 0 ? (
                    <div className="p-6 text-center">
                        <Pill className="w-8 h-8 mx-auto mb-2" style={{ color: 'var(--color-warm-300)' }} />
                        <p className="text-sm" style={{ color: 'rgba(44,44,44,0.4)', fontFamily: 'var(--font-sans)' }}>
                            {canEdit ? 'No medicines added yet. Click "Add Medicine" to start.' : 'No medicines in this prescription.'}
                        </p>
                    </div>
                ) : (
                    <div className="divide-y" style={{ borderColor: 'var(--color-warm-100)' }}>
                        {prescription.medicines.map((med, i) => (
                            <div key={i} className="p-4 grid gap-3" style={{ gridTemplateColumns: '1fr 1fr 1fr 1fr auto', alignItems: 'start' }}>
                                {/* Name */}
                                <div>
                                    <label className="block text-xs font-medium mb-1" style={{ color: 'rgba(44,44,44,0.5)', fontFamily: 'var(--font-sans)' }}>Medicine *</label>
                                    {canEdit ? (
                                        <input
                                            className="input-base w-full text-sm"
                                            placeholder="e.g. Triphala Churna"
                                            value={med.name}
                                            list="medicine-catalogue"
                                            onChange={e => updateMedicine(i, 'name', e.target.value)}
                                        />
                                    ) : (
                                        <p className="text-sm font-medium">{med.name}</p>
                                    )}
                                </div>

                                {/* Dosage */}
                                <div>
                                    <label className="block text-xs font-medium mb-1" style={{ color: 'rgba(44,44,44,0.5)', fontFamily: 'var(--font-sans)' }}>Dosage</label>
                                    {canEdit ? (
                                        <input
                                            className="input-base w-full text-sm"
                                            placeholder="e.g. 5g / 2 tablets"
                                            value={med.dosage ?? ''}
                                            onChange={e => updateMedicine(i, 'dosage', e.target.value)}
                                        />
                                    ) : (
                                        <p className="text-sm">{med.dosage ?? '—'}</p>
                                    )}
                                </div>

                                {/* Frequency */}
                                <div>
                                    <label className="block text-xs font-medium mb-1" style={{ color: 'rgba(44,44,44,0.5)', fontFamily: 'var(--font-sans)' }}>Frequency</label>
                                    {canEdit ? (
                                        <select
                                            className="input-base w-full text-sm"
                                            value={med.frequency ?? ''}
                                            onChange={e => updateMedicine(i, 'frequency', e.target.value)}
                                        >
                                            <option value="">Select…</option>
                                            {FREQ_OPTIONS.map(f => <option key={f} value={f}>{f}</option>)}
                                        </select>
                                    ) : (
                                        <p className="text-sm">{med.frequency ?? '—'}</p>
                                    )}
                                </div>

                                {/* Duration */}
                                <div>
                                    <label className="block text-xs font-medium mb-1" style={{ color: 'rgba(44,44,44,0.5)', fontFamily: 'var(--font-sans)' }}>Duration</label>
                                    {canEdit ? (
                                        <select
                                            className="input-base w-full text-sm"
                                            value={med.duration ?? ''}
                                            onChange={e => updateMedicine(i, 'duration', e.target.value)}
                                        >
                                            <option value="">Select…</option>
                                            {DUR_OPTIONS.map(d => <option key={d} value={d}>{d}</option>)}
                                        </select>
                                    ) : (
                                        <p className="text-sm">{med.duration ?? '—'}</p>
                                    )}
                                </div>

                                {/* Remove */}
                                {canEdit && (
                                    <button
                                        onClick={() => removeMedicine(i)}
                                        style={{ padding: 6, borderRadius: 6, border: 'none', background: '#fee2e2', color: '#b91c1c', cursor: 'pointer', marginTop: 20 }}
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                )}

                                {/* Instructions — full row */}
                                {canEdit && (
                                    <div style={{ gridColumn: '1 / -1' }}>
                                        <div className="flex items-center justify-between mb-1">
                                            <label className="block text-xs font-medium" style={{ color: 'rgba(44,44,44,0.5)', fontFamily: 'var(--font-sans)' }}>Instructions</label>
                                            <AIAssistButton
                                                value={med.instructions ?? ''}
                                                mode="prescription_instructions"
                                                onAccept={(text) => updateMedicine(i, 'instructions', text)}
                                                context={aiContext}
                                                className="shrink-0"
                                            />
                                        </div>
                                        <input
                                            className="input-base w-full text-sm"
                                            placeholder="e.g. With warm water before bed"
                                            value={med.instructions ?? ''}
                                            onChange={e => updateMedicine(i, 'instructions', e.target.value)}
                                        />
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* ── Treatment Notes ─────────────────────────────────── */}
            <div className="card mb-5 p-5">
                <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                        <Stethoscope className="w-4 h-4" style={{ color: 'var(--color-forest-600)' }} />
                        <h2 className="font-semibold text-sm" style={{ fontFamily: 'var(--font-display)', color: 'var(--color-forest-700)' }}>Treatment Notes</h2>
                    </div>
                    {canEdit && (
                        <AIAssistButton
                            value={prescription.treatment_notes ?? ''}
                            mode="treatment_plan"
                            onAccept={(text) => setPrescription(p => ({ ...p, treatment_notes: text }))}
                            context={aiContext}
                        />
                    )}
                </div>
                {canEdit ? (
                    <AutoResizeTextarea
                        minRows={2}
                        placeholder="Add treatment observations, clinical notes…"
                        value={prescription.treatment_notes ?? ''}
                        onChange={e => setPrescription(p => ({ ...p, treatment_notes: e.target.value }))}
                    />
                ) : (
                    <p className="text-sm" style={{ color: prescription.treatment_notes ? 'var(--color-charcoal)' : 'rgba(44,44,44,0.35)', fontFamily: 'var(--font-sans)' }}>
                        {prescription.treatment_notes || 'No treatment notes recorded.'}
                    </p>
                )}
            </div>

            {/* ── Diet & Lifestyle ─────────────────────────────── */}
            <div className="grid md:grid-cols-2 gap-5 mb-5">
                <div className="card p-5">
                    <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                            <Salad className="w-4 h-4" style={{ color: 'var(--color-forest-600)' }} />
                            <h2 className="font-semibold text-sm" style={{ fontFamily: 'var(--font-display)', color: 'var(--color-forest-700)' }}>Diet Advice</h2>
                        </div>
                        {canEdit && (
                            <AIAssistButton
                                value={prescription.diet_advice ?? ''}
                                mode="diet_advice"
                                onAccept={(text) => setPrescription(p => ({ ...p, diet_advice: text }))}
                                context={aiContext}
                            />
                        )}
                    </div>
                    {canEdit ? (
                        <AutoResizeTextarea
                            minRows={2}
                            placeholder="Foods to eat, foods to avoid…"
                            value={prescription.diet_advice ?? ''}
                            onChange={e => setPrescription(p => ({ ...p, diet_advice: e.target.value }))}
                        />
                    ) : (
                        <p className="text-sm" style={{ color: prescription.diet_advice ? 'var(--color-charcoal)' : 'rgba(44,44,44,0.35)', fontFamily: 'var(--font-sans)' }}>
                            {prescription.diet_advice || '—'}
                        </p>
                    )}
                </div>
                <div className="card p-5">
                    <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                            <Moon className="w-4 h-4" style={{ color: 'var(--color-forest-600)' }} />
                            <h2 className="font-semibold text-sm" style={{ fontFamily: 'var(--font-display)', color: 'var(--color-forest-700)' }}>Lifestyle Advice</h2>
                        </div>
                        {canEdit && (
                            <AIAssistButton
                                value={prescription.lifestyle_advice ?? ''}
                                mode="lifestyle_advice"
                                onAccept={(text) => setPrescription(p => ({ ...p, lifestyle_advice: text }))}
                                context={aiContext}
                            />
                        )}
                    </div>
                    {canEdit ? (
                        <AutoResizeTextarea
                            minRows={2}
                            placeholder="Rest, exercise, stress management…"
                            value={prescription.lifestyle_advice ?? ''}
                            onChange={e => setPrescription(p => ({ ...p, lifestyle_advice: e.target.value }))}
                        />
                    ) : (
                        <p className="text-sm" style={{ color: prescription.lifestyle_advice ? 'var(--color-charcoal)' : 'rgba(44,44,44,0.35)', fontFamily: 'var(--font-sans)' }}>
                            {prescription.lifestyle_advice || '—'}
                        </p>
                    )}
                </div>
            </div>

            {/* ── Follow-up ─────────────────────────────────────── */}
            <div className="card p-5">
                <div className="flex items-center gap-2 mb-3">
                    <Calendar className="w-4 h-4" style={{ color: 'var(--color-forest-600)' }} />
                    <h2 className="font-semibold text-sm" style={{ fontFamily: 'var(--font-display)', color: 'var(--color-forest-700)' }}>Follow-up</h2>
                </div>
                {canEdit ? (
                    <input
                        className="input-base w-full text-sm"
                        placeholder="e.g. Review after 14 days / After completing course"
                        value={prescription.follow_up_notes ?? ''}
                        onChange={e => setPrescription(p => ({ ...p, follow_up_notes: e.target.value }))}
                    />
                ) : (
                    <p className="text-sm" style={{ color: prescription.follow_up_notes ? 'var(--color-charcoal)' : 'rgba(44,44,44,0.35)', fontFamily: 'var(--font-sans)' }}>
                        {prescription.follow_up_notes || '—'}
                    </p>
                )}
            </div>

            {/* Print preview */}
            {showPrint && (
                <PrintPreviewModal
                    title={`Prescription — ${visit.patients?.full_name}`}
                    onClose={() => setShowPrint(false)}
                >
                    <PrescriptionPrintA4 prescription={printData} clinic={clinicInfo} />
                </PrintPreviewModal>
            )}

            {/* Mark Complete confirmation modal */}
            <Modal open={showCompleteModal} onClose={() => setShowCompleteModal(false)} title="Mark Visit Complete?" size="sm">
                <div className="space-y-4">
                    <p className="text-sm" style={{ color: 'rgba(44,44,44,0.7)', fontFamily: 'var(--font-sans)' }}>
                        This will finalize the visit for <strong>{visit.patients?.full_name}</strong> and trigger
                        automatic session marking if applicable.
                    </p>
                    <div className="flex gap-3 justify-end">
                        <Button variant="secondary" onClick={() => setShowCompleteModal(false)}>Cancel</Button>
                        <Button variant="gold" onClick={completeVisit} loading={completing}
                            style={{ background: 'var(--color-forest-700)', borderColor: 'var(--color-forest-700)' }}>
                            Yes, Mark Complete
                        </Button>
                    </div>
                </div>
            </Modal>
        </div>
    )
}
