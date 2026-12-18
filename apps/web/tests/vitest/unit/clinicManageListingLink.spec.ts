import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it, vi } from 'vitest'
import type { FacilitySearchResult } from '@findadoc/web-base/utils/searchDirectory'

vi.mock('~/composables/useUmamiTracking', () => ({
    useUmami: () => ({ track: vi.fn() })
}))

const { default: ClinicCorrectionPrompt } = await import('~/components/clinic/ClinicCorrectionPrompt.vue')

describe('ClinicCorrectionPrompt', () => {
    it('links to the claim for this clinic on clinics.findadoc.jp', async () => {
        // Only the fields the prompt reads. A fake facility.
        const facility = { id: 'fake facility/1', verificationStatus: null } as unknown as FacilitySearchResult
        const prompt = await mountSuspended(ClinicCorrectionPrompt, { props: { facility } })

        expect(prompt.get('[data-testid="clinic-manage-listing"]').attributes('href'))
            .to.equal('https://clinics.findadoc.jp/claim?facility=fake%20facility%2F1')
    })
})
