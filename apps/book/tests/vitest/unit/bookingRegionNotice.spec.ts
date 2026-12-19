import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Facility } from '@findadoc/graphql'
import BookingRegionNotice from '~/components/BookingRegionNotice.vue'

const fetchClinicFacility = vi.fn()

vi.mock('~/utils/clinicFacility', () => ({
    fetchClinicFacility: (id: string) => fetchClinicFacility(id)
}))

const FORM = {
    clinicName: 'Sample Online Clinic',
    clinicNameJa: 'サンプルオンラインクリニック',
    facilityId: '00000000-0000-4000-8000-000000000099',
    clinicSiteSlug: null
}

function clinicWith(contact: { phone?: string, email?: string, website?: string }): Facility {
    return {
        id: FORM.facilityId,
        nameEn: FORM.clinicName,
        nameJa: FORM.clinicNameJa,
        slug: 'sample-online-clinic',
        contact: { phone: '', email: '', website: '', googleMapsUrl: '', ...contact, address: null }
    } as unknown as Facility
}

async function mountNotice() {
    const notice = await mountSuspended(BookingRegionNotice, { props: { form: FORM } })
    await flushPromises()
    return notice
}

describe('BookingRegionNotice', () => {
    beforeEach(() => {
        fetchClinicFacility.mockReset()
    })

    it('links an https website and shows it without the scheme', async () => {
        fetchClinicFacility.mockResolvedValue(clinicWith({ website: 'https://clinic.example.jp/Access' }))
        const notice = await mountNotice()

        const link = notice.get('[data-testid="clinic-booking-region-website"]')
        expect(link.attributes('href')).toBe('https://clinic.example.jp/Access')
        expect(link.element.firstChild?.textContent).toBe('clinic.example.jp/Access')
        expect(link.get('.sr-only').text()).toBe('(opens in a new tab)')
        expect(link.attributes('rel')).toBe('noopener noreferrer')
    })

    it('does not turn a bare host or an http address into a link', async () => {
        for (const website of ['www.example.jp', 'http://example.jp', 'javascript:alert(1)']) {
            fetchClinicFacility.mockResolvedValue(clinicWith({ phone: '+81355550100', website }))
            const notice = await mountNotice()

            expect(notice.find('[data-testid="clinic-booking-region-website"]').exists(), website).toBe(false)
            // The clinic page link goes to the site; no link carries the stored website.
            expect(notice.find('a[href*="example.jp"], a[href^="javascript:"]').exists()).toBe(false)
        }
    })

    it('does not tell the visitor to contact the clinic when no contact is listed or it cannot load', async () => {
        for (const clinic of [null, clinicWith({ website: 'www.example.jp' })]) {
            fetchClinicFacility.mockResolvedValue(clinic)
            const notice = await mountNotice()

            expect(notice.find('[data-testid="clinic-booking-region-contact"]').exists()).toBe(false)
            expect(notice.get('[data-testid="clinic-booking-region-body"]').text()).not.toContain(FORM.clinicName)
        }
    })

    it('tells the visitor to contact the clinic when a phone is listed', async () => {
        fetchClinicFacility.mockResolvedValue(clinicWith({ phone: '+81355550100' }))
        const notice = await mountNotice()

        expect(notice.find('[data-testid="clinic-booking-region-contact"]').exists()).toBe(true)
        expect(notice.get('[data-testid="clinic-booking-region-body"]').text()).toContain(FORM.clinicName)
    })
})
