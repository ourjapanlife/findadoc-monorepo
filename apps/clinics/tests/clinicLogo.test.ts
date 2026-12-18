import { describe, expect, it } from 'vitest'
import type { ClinicBranding } from '@findadoc/graphql'
import { clinicLogoUrl } from '../utils/clinicLogo'

function branding(logoPath: string | null): ClinicBranding {
    return { displayName: 'Clinic', logoPath, primary: null, wordmark: null } as ClinicBranding
}

describe('clinicLogoUrl', () => {
    it('loads a stored logo path from findadoc.jp', () => {
        expect(clinicLogoUrl(branding('/clinic-landings/showcase/logo.png')))
            .toBe('https://www.findadoc.jp/clinic-landings/showcase/logo.png')
    })

    it('gives no URL for a missing or unsafe path', () => {
        expect(clinicLogoUrl(branding(null))).toBeNull()
        expect(clinicLogoUrl(branding('//evil.example/logo.png'))).toBeNull()
        expect(clinicLogoUrl(branding('javascript:alert(1)'))).toBeNull()
    })
})
