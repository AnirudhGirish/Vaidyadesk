/** Tooth-chart vocabulary shared by the chart UI, prints and the AI recap. */
import type { DentalChart, ToothStatus } from "@/types/database";

export const TOOTH_STATUS: Record<ToothStatus, { label: string; bg: string; fg: string }> = {
    caries: { label: 'Caries', bg: '#FEE2E2', fg: '#B91C1C' },
    filled: { label: 'Filled', bg: '#DBEAFE', fg: '#1D4ED8' },
    root_canal: { label: 'Root canal', bg: '#EDE9FE', fg: '#6D28D9' },
    crown: { label: 'Crown', bg: '#FEF3C7', fg: '#B45309' },
    implant: { label: 'Implant', bg: '#CFFAFE', fg: '#0E7490' },
    missing: { label: 'Missing', bg: '#E5E7EB', fg: '#4B5563' },
    extraction_needed: { label: 'Extraction needed', bg: '#FFE4E6', fg: '#BE123C' },
    watch: { label: 'Watch', bg: '#FEF9C3', fg: '#A16207' },
}

/** One line per charted tooth, for summaries and the AI recap. */
export function summariseChart(chart: DentalChart | null | undefined): string[] {
    return Object.entries(chart ?? {})
        .sort(([a], [b]) => Number(a) - Number(b))
        .map(([tooth, e]) => `${tooth}: ${TOOTH_STATUS[e.status]?.label ?? e.status}${e.note ? ` (${e.note})` : ''}`)
}
