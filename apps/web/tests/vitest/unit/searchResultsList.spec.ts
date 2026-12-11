import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'
import { createI18n } from 'vue-i18n'
import enUS from '~/i18n/locales/en.json'

const isLoading = ref(false)

vi.mock('~/composables/useSearchDirectory', () => ({
    useSearchDirectory: () => ({
        isLoading,
        isOffline: ref(false),
        isReady: computed(() => !isLoading.value),
        hasLoadError: ref(false),
        reloadDirectory: vi.fn(),
        paginatedResults: ref([]),
        totalResults: ref(0),
        hasMore: ref(false),
        loadMore: vi.fn()
    })
}))

const { default: SearchResultsList } = await import('~/components/search/SearchResultsList.vue')

const i18n = createI18n({ legacy: false, locale: 'en-US', messages: { 'en-US': enUS }, missingWarn: false })

function mountList() {
    return mount(SearchResultsList, { global: { plugins: [i18n], stubs: { SVGNoSearchResults: true } } })
}

describe('SearchResultsList', () => {
    beforeEach(() => {
        setActivePinia(createPinia())
    })

    it('reserves a screen of height while the directory loads', () => {
        isLoading.value = true

        expect(mountList().get('section').classes()).toContain('min-h-screen')
    })

    it('fits its content once the results have rendered', () => {
        isLoading.value = false

        expect(mountList().get('section').classes()).not.toContain('min-h-screen')
    })
})
