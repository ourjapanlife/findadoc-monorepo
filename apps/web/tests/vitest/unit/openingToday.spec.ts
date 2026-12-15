import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createI18n } from 'vue-i18n'
import { OpeningDay, type OpeningHours } from '@findadoc/graphql'
import enUS from '~/i18n/locales/en.json'
import OpeningToday from '~/components/search/OpeningToday.vue'
import { openingDayOn, todayHours } from '@findadoc/web-base/utils/openingHours'

const i18n = createI18n({ legacy: false, locale: 'en-US', messages: { 'en-US': enUS }, missingWarn: false })
const t = (key: string, params?: Record<string, string>) => i18n.global.t(key, params ?? {})

// Open weekdays with a lunch break, Saturday mornings, closed Sundays and public holidays.
const HOURS: OpeningHours[] = [
    ...[OpeningDay.Monday, OpeningDay.Tuesday, OpeningDay.Wednesday, OpeningDay.Thursday, OpeningDay.Friday]
        .flatMap(day => [
            { day, opens: '09:00', closes: '12:30' },
            { day, opens: '15:00', closes: '18:30' }
        ]),
    { day: OpeningDay.Saturday, opens: '09:00', closes: '13:00' }
]

describe('openingDayOn (#294)', () => {
    it('uses the weekday on an ordinary day', () => {
        expect(openingDayOn('2026-12-02')).toBe(OpeningDay.Wednesday)
        expect(openingDayOn('2026-12-06')).toBe(OpeningDay.Sunday)
    })

    it('uses the public-holiday row on a Japanese public holiday', () => {
        // Labor Thanksgiving Day, a Monday.
        expect(openingDayOn('2026-11-23')).toBe(OpeningDay.PublicHoliday)
    })
})

describe('todayHours (#294)', () => {
    it('gives today\'s blocks on an open day', () => {
        expect(todayHours(HOURS, '2026-12-02', t))
            .toEqual({
                day: OpeningDay.Wednesday,
                closed: false,
                keypath: 'openingHours.today',
                ranges: ['09:00–12:30', '15:00–18:30'],
                text: 'Today: 09:00–12:30, 15:00–18:30'
            })
    })

    it('says closed on a day with no block once any hours are known', () => {
        expect(todayHours(HOURS, '2026-12-06', t)?.text).toBe('Closed today')
    })

    it('uses the holiday hours on a holiday that falls on a weekday, and says so', () => {
        expect(todayHours(HOURS, '2026-11-23', t)?.text).toBe('Closed today (public holiday)')
        const withHolidayHours = [...HOURS, { day: OpeningDay.PublicHoliday, opens: '10:00', closes: '12:00' }]
        expect(todayHours(withHolidayHours, '2026-11-23', t)?.text).toBe('Today (public holiday): 10:00–12:00')
    })

    it('shows nothing when the hours are unknown', () => {
        expect(todayHours([], '2026-12-02', t)).toBeNull()
        expect(todayHours(null, '2026-12-02', t)).toBeNull()
    })
})

describe('OpeningToday', () => {
    afterEach(() => {
        vi.useRealTimers()
    })

    it('reads today in Japan time, not the browser\'s time zone', async () => {
        // 2026-12-02 20:00 UTC is already Thursday morning in Japan.
        vi.useFakeTimers({ toFake: ['Date'] })
        vi.setSystemTime(new Date('2026-12-02T20:00:00.000Z'))

        const wrapper = mount(OpeningToday, { props: { hours: HOURS }, global: { plugins: [i18n] } })
        await nextTick()

        expect(wrapper.get('[data-testid="opening-today"]').text()).toBe('Today: 09:00–12:30, 15:00–18:30')
        expect(openingDayOn('2026-12-03')).toBe(OpeningDay.Thursday)
    })

    it('keeps each time range on one line', async () => {
        vi.useFakeTimers({ toFake: ['Date'] })
        vi.setSystemTime(new Date('2026-12-02T03:00:00.000Z'))

        const wrapper = mount(OpeningToday, { props: { hours: HOURS }, global: { plugins: [i18n] } })
        await nextTick()

        expect(wrapper.findAll('.whitespace-nowrap').map(range => range.text())).toEqual(['09:00–12:30', '15:00–18:30'])
    })

    it('renders nothing when the hours are unknown', async () => {
        const wrapper = mount(OpeningToday, { props: { hours: [] }, global: { plugins: [i18n] } })
        await nextTick()

        expect(wrapper.find('[data-testid="opening-today"]').exists()).toBe(false)
    })
})
