import { VaidyaLogo } from '@/components/common/VaidyaLogo'

/** Clinic logo if one is set in Settings, otherwise the product mark. */
export function BrandMark({ logoUrl, size = 20 }: { logoUrl?: string | null; size?: number }) {
    if (logoUrl) {
        // eslint-disable-next-line @next/next/no-img-element
        return <img src={logoUrl} alt="" style={{ width: size, height: size, objectFit: 'contain' }} />
    }
    return <VaidyaLogo style={{ width: size, height: size, color: 'var(--color-gold-400)' }} />
}
