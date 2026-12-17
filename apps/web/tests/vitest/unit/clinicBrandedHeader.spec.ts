import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import type { ClinicBranding } from '@findadoc/graphql'
import ClinicBrandedHeader from '~/components/clinic/ClinicBrandedHeader.vue'
import type { ClinicBrandedChrome } from '~/composables/useClinicBranding'

const SHOWCASE: ClinicBranding = {
    displayName: 'Multilingual Online Clinic',
    wordmark: { ja: '多言語オンラインクリニック', en: 'Multilingual Online Clinic' },
    logoPath: null,
    primary: '#177A80'
}

function chrome(overrides: Partial<ClinicBrandedChrome>): ClinicBrandedChrome {
    return { branding: SHOWCASE, localeSelector: true, ...overrides }
}

describe('ClinicBrandedHeader on patient pages (online consult v2 §4)', () => {
    it('shows the clinic wordmark and no account controls: the site signs nobody in', async () => {
        const wrapper = await mountSuspended(ClinicBrandedHeader, { props: { chrome: chrome({}) } })

        expect(wrapper.find('[data-testid="clinic-branded-wordmark"]').text()).toBe('Multilingual Online Clinic')
        expect(wrapper.find('[data-testid="clinic-branded-sign-out"]').exists()).toBe(false)
        expect(wrapper.find('[data-testid="clinic-branded-switch-clinic"]').exists()).toBe(false)
    })
})
