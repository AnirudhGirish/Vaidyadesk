'use client'

import { createContext, useContext } from 'react'
import type { PracticeType } from '@/types/database'

export interface ClinicInfo {
    clinicName: string
    practiceType: PracticeType
}

const ClinicContext = createContext<ClinicInfo>({ clinicName: '', practiceType: 'general' })

export function ClinicProvider({ value, children }: { value: ClinicInfo; children: React.ReactNode }) {
    return <ClinicContext.Provider value={value}>{children}</ClinicContext.Provider>
}

export function useClinic(): ClinicInfo {
    return useContext(ClinicContext)
}

/** True when the clinic uses Ayurveda fields (prakriti, vikriti, nadi) and wording. */
export function useAyurveda(): boolean {
    return useContext(ClinicContext).practiceType === 'ayurveda'
}

/** True when the clinic is a dental practice (tooth chart, dental wording). */
export function useDental(): boolean {
    return useContext(ClinicContext).practiceType === 'dental'
}
