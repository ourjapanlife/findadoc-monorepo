import { mountSuspended } from '@nuxt/test-utils/runtime'
import type { VueWrapper } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import {
    Degree,
    FacilityVerificationStatus,
    Gender,
    Locale,
    type HealthcareProfessional
} from '@findadoc/graphql'
import SearchResultDetails from '~/components/search/SearchResultDetails.vue'
import type { FacilitySearchResult } from '@findadoc/web-base/utils/searchDirectory'

const FAKE_DATE = '2026-11-01T00:00:00.000Z'

function doctor(id: string, firstName: string, gender: Gender, primaryLicense: Degree): HealthcareProfessional {
    return {
        id,
        names: [{ firstName, lastName: 'Example', locale: Locale.EnUs }],
        gender,
        primaryLicense,
        degrees: [primaryLicense],
        additionalCredentials: [],
        specialties: [],
        spokenLanguages: [],
        facilityIds: ['fake-clinic'],
        createdDate: FAKE_DATE,
        updatedDate: FAKE_DATE
    } satisfies HealthcareProfessional
}

// Fake people, in directory order: a man first, so "matches first" is visible.
const healthcareProfessionals = [
    doctor('fake-1', 'Ken', Gender.Male, Degree.Md),
    doctor('fake-2', 'Hana', Gender.Female, Degree.Md),
    doctor('fake-3', 'Sora', Gender.Unknown, Degree.Md),
    doctor('fake-4', 'Mei', Gender.Female, Degree.Dds)
]

const clinic = {
    id: 'fake-clinic',
    nameEn: 'Fake Clinic',
    nameJa: 'フェイククリニック',
    bookingEnabled: false,
    online: false,
    openingHours: [],
    supportedLanguages: [],
    careServices: [],
    paymentOptions: [],
    verificationStatus: FacilityVerificationStatus.Unverified,
    healthcareProfessionalIds: healthcareProfessionals.map(professional => professional.id),
    contact: {
        googleMapsUrl: 'https://maps.google.com/?cid=1',
        phone: '03-0000-0000',
        address: {
            addressLine1En: '1-1 Example',
            addressLine1Ja: '例1-1',
            cityEn: 'Minato',
            cityJa: '港区',
            postalCode: '000-0000',
            prefectureEn: 'Tokyo',
            prefectureJa: '東京都'
        }
    },
    createdDate: FAKE_DATE,
    updatedDate: FAKE_DATE,
    healthcareProfessionals
} satisfies FacilitySearchResult

const ITEM = '[data-testid="search-details-professional"]'

function names(wrapper: Pick<VueWrapper, 'findAll'>) {
    return wrapper.findAll(`${ITEM} a`).map(link => link.text())
}

describe('doctor matches on the clinic details (#336)', () => {
    it('lists every doctor, matches first, and dims the rest on search', async () => {
        const wrapper = await mountSuspended(SearchResultDetails, {
            props: { facility: clinic, filters: { gender: 'female' } }
        })

        expect(names(wrapper)).toEqual(['Hana Example', 'Mei Example', 'Ken Example', 'Sora Example'])
        expect(wrapper.findAll(ITEM).map(item => item.attributes('data-matches'))).toEqual([
            'true',
            'true',
            'false',
            'false'
        ])
        expect(wrapper.findAll('[data-testid="search-details-professional-matches"]')).toHaveLength(2)
        expect(wrapper.find('[data-testid="search-details-match-count"]').text()).toBe('2 of 4 match')
        // The search already has the bar, so the panel adds no chips of its own.
        expect(wrapper.find('[data-testid="clinic-doctor-filters"]').exists()).toBe(false)
    })

    it('keeps directory order and tags nobody without a doctor filter', async () => {
        const wrapper = await mountSuspended(SearchResultDetails, {
            props: { facility: clinic, filters: { insurance: 'accepted' } }
        })

        expect(names(wrapper)).toEqual(['Ken Example', 'Hana Example', 'Sora Example', 'Mei Example'])
        expect(wrapper.find('[data-testid="search-details-match-count"]').exists()).toBe(false)
    })

    it('gives the clinic page its own type and gender, both Any at first', async () => {
        const wrapper = await mountSuspended(SearchResultDetails, { props: { facility: clinic, surface: 'clinic' } })

        expect(wrapper.find('[data-testid="clinic-doctor-filters"]').exists()).toBe(true)
        expect(wrapper.find<HTMLInputElement>('[data-testid="clinic-filter-gender-any"] input').element.checked).toBe(true)
        expect(wrapper.find<HTMLInputElement>('[data-testid="clinic-filter-type-any"] input').element.checked).toBe(true)

        await wrapper.find('[data-testid="clinic-filter-type-dentist"] input').setValue(true)

        expect(names(wrapper)[0]).toBe('Mei Example')
        expect(wrapper.find('[data-testid="search-details-match-count"]').text()).toBe('1 of 4 matches')
    })
})
