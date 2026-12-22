import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import { Locale, type Facility, type HealthcareProfessional } from '@findadoc/graphql'
import SearchResultCard from '~/components/search/SearchResultCard.vue'
import SearchResultDetails from '~/components/search/SearchResultDetails.vue'
import type { FacilitySearchResult } from '@findadoc/web-base/utils/searchDirectory'

function result(healthcareProfessionals: HealthcareProfessional[]): FacilitySearchResult {
    return {
        id: 'fake-clinic',
        slug: 'fake-clinic',
        nameEn: 'Fake Clinic',
        nameJa: 'フェイククリニック',
        supportedLanguages: [Locale.EnUs],
        paymentOptions: [],
        healthcareProfessionalIds: healthcareProfessionals.map(professional => professional.id),
        contact: {
            address: { cityEn: 'Minato', cityJa: '港区', prefectureEn: 'Tokyo', prefectureJa: '東京都' }
        },
        healthcareProfessionals
    } as unknown as Facility & { healthcareProfessionals: HealthcareProfessional[] }
}

const doctor = {
    id: 'fake-doctor',
    slug: 'fake-doctor',
    names: [{ firstName: 'Taro', lastName: 'Example', locale: Locale.EnUs }],
    degrees: [],
    specialties: [],
    spokenLanguages: [Locale.EnUs],
    facilityIds: ['fake-clinic']
} as unknown as HealthcareProfessional

describe('language names on the clinic card and details', () => {
    it('names the clinic\'s and the doctor\'s languages in the reader\'s language', async () => {
        const facility = { ...result([{ ...doctor, spokenLanguages: [Locale.JaJp] } as HealthcareProfessional]) }
        const details = await mountSuspended(SearchResultDetails, { props: { facility } })

        expect(details.find('[data-testid="facility-languages"]').text()).toContain('English')
        expect(details.find('[data-testid="search-details-professional"]').text()).toContain('Japanese')
        expect(details.text()).not.toContain('日本語')
    })
})

describe('the clinic language caveat on the search card', () => {
    const caveat = '[data-testid="facility-languages-caveat"]'

    it('shows it when the clinic lists a language none of the doctors shown speaks', async () => {
        const interpreters = { ...result([]), supportedLanguages: [Locale.JaJp, Locale.ZhCn] }
        const card = await mountSuspended(SearchResultCard, { props: { result: interpreters, from: 'hub' } })

        expect(card.find(caveat).exists()).toBe(true)
    })

    it('leaves it out when a doctor shown speaks every language the clinic lists', async () => {
        const card = await mountSuspended(SearchResultCard, { props: { result: result([doctor]), from: 'results' } })

        expect(card.find(caveat).exists()).toBe(false)
    })
})

describe('a clinic with no listed doctor (#21)', () => {
    it('says on the search card that no doctors are listed yet', async () => {
        const wrapper = await mountSuspended(SearchResultCard, { props: { result: result([]), from: 'results' } })

        expect(wrapper.find('[data-testid="search-result-no-professionals"]').text()).toBe('No doctors listed yet')
    })

    it('explains on the clinic details that we have no doctor data, and links to adding one', async () => {
        const wrapper = await mountSuspended(SearchResultDetails, { props: { facility: result([]) } })

        const note = wrapper.find('[data-testid="search-details-no-professionals"]')
        expect(note.exists()).toBe(true)
        expect(note.text()).toContain('We don\'t have details about individual doctors at this clinic yet.')
        expect(wrapper.find('[data-testid="search-details-add-professional"]').attributes('href')).toMatch(/\/submit$/)
    })

    it('shows no note when the clinic lists doctors but the search filtered them all out', async () => {
        const filteredOut = { ...result([]), healthcareProfessionalIds: ['fake-doctor'] }
        const card = await mountSuspended(SearchResultCard, { props: { result: filteredOut, from: 'results' } })
        const details = await mountSuspended(SearchResultDetails, { props: { facility: filteredOut } })

        expect(card.find('[data-testid="search-result-no-professionals"]').exists()).toBe(false)
        expect(details.find('[data-testid="search-details-no-professionals"]').exists()).toBe(false)
        expect(details.text()).not.toContain('No professionals listed')
    })

    it('shows no note once a doctor is listed', async () => {
        const card = await mountSuspended(SearchResultCard, { props: { result: result([doctor]), from: 'results' } })
        const details = await mountSuspended(SearchResultDetails, { props: { facility: result([doctor]) } })

        expect(card.find('[data-testid="search-result-no-professionals"]').exists()).toBe(false)
        expect(details.find('[data-testid="search-details-no-professionals"]').exists()).toBe(false)
        expect(details.findAll('[data-testid="search-details-professional"]')).toHaveLength(1)
    })
})
