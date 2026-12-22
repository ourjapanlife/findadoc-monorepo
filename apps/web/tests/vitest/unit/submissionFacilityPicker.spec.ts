import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref, type Ref } from 'vue'
import { createI18n } from 'vue-i18n'
import type { Facility } from '@findadoc/graphql'
import enUS from '~/i18n/locales/en.json'
import type { ExistingFacilityMatch } from '@findadoc/web-base/utils/existingFacility'
import type { SearchDirectory } from '@findadoc/web-base/utils/searchDirectoryQuery'
import SubmissionFacilityPicker from '~/components/submission/SubmissionFacilityPicker.vue'

const directoryData = ref<SearchDirectory | undefined>(undefined)
const directoryError = ref(false)
const directoryFetchStatus = ref<'fetching' | 'paused' | 'idle'>('idle')
const refetch = vi.fn()
const fetchSpy = vi.fn()

const directoryEnabled = vi.fn<(enabled: boolean) => void>()

vi.mock('@findadoc/web-base/composables/useSearchDirectoryQuery', async () => {
    const { toValue, watchEffect } = await import('vue')
    return {
        useSearchDirectoryQuery: (options: { enabled: Ref<boolean> }) => {
            watchEffect(() => directoryEnabled(toValue(options.enabled)))
            return { data: directoryData, isError: directoryError, fetchStatus: directoryFetchStatus, refetch }
        }
    }
})

const i18n = createI18n({ legacy: false, locale: 'en-US', messages: { 'en-US': enUS }, missingWarn: false })

const sakuraClinic = {
    id: '00000000-0000-4000-8000-000000000001',
    nameEn: 'Sakura Clinic',
    nameJa: 'さくらクリニック',
    contact: {
        googleMapsUrl: '',
        address: { prefectureEn: 'Tokyo', cityEn: 'Minato', prefectureJa: '東京都', cityJa: '港区' }
    },
    mapLatitude: 35.66,
    mapLongitude: 139.73,
    googlePlaceId: 'ChIJFakeSakura',
    online: false
} as unknown as Facility

const sakuraMatch: ExistingFacilityMatch = {
    id: sakuraClinic.id,
    nameEn: 'Sakura Clinic',
    nameJa: 'さくらクリニック',
    prefectureEn: 'Tokyo',
    cityEn: 'Minato',
    prefectureJa: '東京都',
    cityJa: '港区',
    googleMapsUrl: '',
    mapLatitude: 35.66,
    mapLongitude: 139.73,
    googlePlaceId: 'ChIJFakeSakura',
    online: false
}

/** Mounts the picker with its v-model wired back into its props, like a parent would. */
function mountPicker(selected: ExistingFacilityMatch | null = null, extraProps: Record<string, unknown> = {}) {
    const wrapper: VueWrapper = mount(SubmissionFacilityPicker, {
        props: {
            selected,
            ...extraProps,
            'onUpdate:selected': (value: ExistingFacilityMatch | null) => wrapper.setProps({ selected: value })
        },
        global: { plugins: [i18n] }
    })
    return wrapper
}

async function typeSearch(wrapper: VueWrapper, text: string) {
    await wrapper.get('[data-testid="submit-input-facility"]').setValue(text)
    await vi.runAllTimersAsync()
}

describe('SubmissionFacilityPicker', () => {
    beforeEach(() => {
        vi.useFakeTimers()
        vi.stubGlobal('fetch', fetchSpy)
        fetchSpy.mockReset()
        directoryEnabled.mockReset()
        directoryFetchStatus.value = 'idle'
        refetch.mockReset()
        directoryError.value = false
        directoryData.value = { facilities: [sakuraClinic], professionals: [] }
    })

    afterEach(() => {
        vi.useRealTimers()
        vi.unstubAllGlobals()
    })

    it('suggests facilities from the cached directory and picks one', async () => {
        const wrapper = mountPicker()

        await typeSearch(wrapper, 'さくら')
        await wrapper.get(`[data-testid="submit-facility-option-${sakuraClinic.id}"]`).trigger('click')

        expect(wrapper.emitted('update:selected')?.[0]).toEqual([sakuraMatch])
    })

    it('sends no request while the visitor types', async () => {
        const wrapper = mountPicker()

        for (const text of ['sa', 'sak', 'saku', 'sakur', 'sakura']) {
            await typeSearch(wrapper, text)
        }

        expect(fetchSpy).not.toHaveBeenCalled()
    })

    it('loads the directory only once the visitor searches', async () => {
        const wrapper = mountPicker()

        expect(directoryEnabled).toHaveBeenLastCalledWith(false)
        await typeSearch(wrapper, 'Sa')

        expect(directoryEnabled).toHaveBeenLastCalledWith(true)
    })

    it('points to the Maps link when nothing matches', async () => {
        const wrapper = mountPicker()

        await typeSearch(wrapper, 'Hoshi Hospital')

        expect(wrapper.find('[data-testid="submit-facility-no-match"]').text())
            .toBe('Not in Find a Doc yet. Paste its Google Maps link below.')
        expect(wrapper.emitted('update:selected')).toBeUndefined()
    })

    it('says the list is loading before the directory arrives', async () => {
        directoryData.value = undefined
        const wrapper = mountPicker()

        await typeSearch(wrapper, 'Sakura')

        expect(wrapper.find('[data-testid="submit-facility-loading"]').exists()).toBe(true)
    })

    it('says the visitor is offline instead of loading for ever', async () => {
        directoryData.value = undefined
        directoryFetchStatus.value = 'paused'
        const wrapper = mountPicker()

        await typeSearch(wrapper, 'Sakura')

        expect(wrapper.find('[data-testid="submit-facility-offline"]').text())
            .toBe('You are offline. Results will load when you reconnect.')
        expect(wrapper.find('[data-testid="submit-facility-loading"]').exists()).toBe(false)
    })

    it('says the list failed to load, not that the clinic is missing, and retries', async () => {
        directoryData.value = undefined
        directoryError.value = true
        const wrapper = mountPicker()

        await typeSearch(wrapper, 'Sakura')

        expect(wrapper.find('[data-testid="submit-facility-no-match"]').exists()).toBe(false)
        await wrapper.get('[data-testid="submit-facility-retry"]').trigger('click')
        expect(refetch).toHaveBeenCalledOnce()
    })

    it('points the invalid search field at the form error', () => {
        const input = mountPicker(null, { invalid: true, errorId: 'submit-facility-error' })
            .get('[data-testid="submit-input-facility"]')

        expect(input.attributes('aria-invalid')).toBe('true')
        expect(input.attributes('aria-describedby')).toBe('submit-facility-hint submit-facility-error')
    })

    it('lets the visitor change a picked facility', async () => {
        const wrapper = mountPicker(sakuraMatch)

        expect(wrapper.get('[data-testid="submit-facility-selected"]').text()).toContain('Sakura Clinic')
        await wrapper.get('[data-testid="submit-facility-clear"]').trigger('click')

        expect(wrapper.emitted('update:selected')?.[0]).toEqual([null])
    })

    it('names the place in romaji on an English page and in kanji on a Japanese one', async () => {
        const english = mountPicker()
        await typeSearch(english, 'Sakura')
        expect(english.get(`[data-testid="submit-facility-option-${sakuraClinic.id}"]`).text()).toContain('Minato, Tokyo')

        i18n.global.locale.value = 'ja-JP'
        try {
            const japanese = mountPicker()
            await typeSearch(japanese, 'さくら')
            const option = japanese.get(`[data-testid="submit-facility-option-${sakuraClinic.id}"]`).text()
            expect(option).toContain('東京都港区')
            expect(option).not.toContain('Minato')
        } finally {
            i18n.global.locale.value = 'en-US'
        }
    })

    it('moves focus to the Change button after a pick, and back to the search after Change', async () => {
        const wrapper = mount(SubmissionFacilityPicker, {
            props: {
                selected: null,
                'onUpdate:selected': (value: ExistingFacilityMatch | null) => wrapper.setProps({ selected: value })
            },
            global: { plugins: [i18n] },
            attachTo: document.body
        })
        try {
            await typeSearch(wrapper, 'Sakura')
            await wrapper.get(`[data-testid="submit-facility-option-${sakuraClinic.id}"]`).trigger('click')
            await vi.runAllTimersAsync()
            expect(document.activeElement).toBe(wrapper.get('[data-testid="submit-facility-clear"]').element)

            await wrapper.get('[data-testid="submit-facility-clear"]').trigger('click')
            await vi.runAllTimersAsync()
            expect(document.activeElement).toBe(wrapper.get('[data-testid="submit-input-facility"]').element)
        } finally {
            wrapper.unmount()
        }
    })
})
