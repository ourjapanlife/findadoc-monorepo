import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import type { VueWrapper } from '@vue/test-utils'
import { Locale, OpeningDay, type Facility, type HealthcareProfessional } from '@findadoc/graphql'
import SearchResultDetails from '~/components/search/SearchResultDetails.vue'
import type { FacilitySearchResult } from '@findadoc/web-base/utils/searchDirectory'

function doctors(count: number): HealthcareProfessional[] {
    return Array.from({ length: count }, (_, index) => ({
        id: `fake-doctor-${index}`,
        slug: `fake-doctor-${index}`,
        names: [{ firstName: `Taro${index}`, lastName: 'Example', locale: Locale.EnUs }],
        degrees: [],
        specialties: [],
        spokenLanguages: [],
        facilityIds: ['fake-clinic']
    }) as unknown as HealthcareProfessional)
}

function clinic(id: string, professionalCount: number): FacilitySearchResult {
    const healthcareProfessionals = doctors(professionalCount)

    return {
        id,
        slug: id,
        nameEn: 'Fake Clinic',
        nameJa: 'フェイククリニック',
        supportedLanguages: [],
        paymentOptions: [],
        healthcareProfessionalIds: healthcareProfessionals.map(professional => professional.id),
        contact: {
            address: { cityEn: 'Minato', cityJa: '港区', prefectureEn: 'Tokyo', prefectureJa: '東京都' }
        },
        healthcareProfessionals
    } as unknown as Facility & { healthcareProfessionals: HealthcareProfessional[] }
}

const ITEM = '[data-testid="search-details-professional"]'
const SHOW_MORE = '[data-testid="search-details-show-more-professionals"]'
const SHOW_ALL = '[data-testid="search-details-show-all-professionals"]'

/** The doctors a reader sees. The rest stay in the HTML, hidden until revealed. */
function shown(wrapper: Pick<VueWrapper, 'findAll'>) {
    return wrapper.findAll(ITEM).filter(item => !item.classes('hidden'))
}

describe('the doctor list on the clinic details', () => {
    it('shows every doctor and no button when the clinic lists five or fewer', async () => {
        const wrapper = await mountSuspended(SearchResultDetails, { props: { facility: clinic('fake-clinic', 5) } })

        expect(shown(wrapper)).toHaveLength(5)
        expect(wrapper.find(SHOW_MORE).exists()).toBe(false)
        expect(wrapper.find(SHOW_ALL).exists()).toBe(false)
    })

    it('shows the first five and reveals five more on each click', async () => {
        const wrapper = await mountSuspended(SearchResultDetails, { props: { facility: clinic('fake-clinic', 12) } })

        expect(shown(wrapper)).toHaveLength(5)
        expect(wrapper.find('h3').text()).toBe('12 professionals')
        expect(wrapper.find(SHOW_MORE).text()).toBe('Show 5 more')

        await wrapper.find(SHOW_MORE).trigger('click')
        expect(shown(wrapper)).toHaveLength(10)
        expect(wrapper.find(SHOW_MORE).text()).toBe('Show 2 more')
        expect(wrapper.find(SHOW_ALL).exists()).toBe(false)

        await wrapper.find(SHOW_MORE).trigger('click')
        expect(shown(wrapper)).toHaveLength(12)
        expect(wrapper.find(SHOW_MORE).exists()).toBe(false)
    })

    it('keeps every doctor link in the HTML while only five show', async () => {
        const wrapper = await mountSuspended(SearchResultDetails, { props: { facility: clinic('fake-clinic', 12) } })

        const links = wrapper.findAll(`${ITEM} a`).map(link => link.attributes('href'))
        expect(links).toHaveLength(12)
        expect(links.at(-1)).toContain('fake-doctor-11')
        expect(shown(wrapper)).toHaveLength(5)
    })

    it('shows every doctor at once from Show all', async () => {
        const wrapper = await mountSuspended(SearchResultDetails, { props: { facility: clinic('fake-clinic', 30) } })

        expect(wrapper.find(SHOW_ALL).text()).toBe('Show all 30')
        await wrapper.find(SHOW_ALL).trigger('click')

        expect(shown(wrapper)).toHaveLength(30)
        expect(wrapper.find(SHOW_MORE).exists()).toBe(false)
    })

    it('marks the Japanese name as Japanese on an English page', async () => {
        const wrapper = await mountSuspended(SearchResultDetails, { props: { facility: clinic('fake-clinic', 1) } })

        const other = wrapper.get('[data-testid="clinic-other-name"]')
        expect(other.text()).toBe('フェイククリニック')
        expect(other.attributes('lang')).toBe('ja')
    })

    it('keeps each opening time range on one line', async () => {
        const facility = {
            ...clinic('fake-clinic', 1),
            openingHours: [
                { day: OpeningDay.Monday, opens: '07:00', closes: '09:00' },
                { day: OpeningDay.Monday, opens: '10:00', closes: '12:30' },
                { day: OpeningDay.Monday, opens: '14:00', closes: '17:00' },
                { day: OpeningDay.Monday, opens: '18:00', closes: '22:00' }
            ]
        }
        const wrapper = await mountSuspended(SearchResultDetails, { props: { facility } })

        const monday = wrapper.get('[data-testid="facility-opening-hours"] dd')
        expect(monday.findAll('.whitespace-nowrap').map(range => range.text()))
            .toEqual(['07:00–09:00', '10:00–12:30', '14:00–17:00', '18:00–22:00'])
        expect(monday.text()).toBe('07:00–09:00, 10:00–12:30, 14:00–17:00, 18:00–22:00')
    })

    it('starts from five again when another clinic opens', async () => {
        const wrapper = await mountSuspended(SearchResultDetails, { props: { facility: clinic('fake-clinic', 30) } })
        await wrapper.find(SHOW_ALL).trigger('click')

        await wrapper.setProps({ facility: clinic('other-fake-clinic', 30) })

        expect(shown(wrapper)).toHaveLength(5)
    })
})
