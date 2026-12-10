import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, Suspense } from 'vue'
import { createI18n } from 'vue-i18n'
import { Gender, Locale, type HealthcareProfessional } from '@findadoc/graphql'
import enUS from '~/i18n/locales/en.json'

const route = { params: { id: 'professional-in-url' } }

vi.mock('vue-router', async importOriginal => ({
    ...await importOriginal<typeof import('vue-router')>(),
    useRoute: () => route
}))
vi.mock('@findadoc/web-base/utils/graphql', () => ({
    gqlClient: { request: vi.fn() },
    graphQLClientRequestWithRetry: vi.fn(() => Promise.resolve({ data: {} }))
}))
vi.mock('@findadoc/web-base/composables/useAppToast', () => ({
    useAppToast: () => ({ error: vi.fn(), success: vi.fn(), info: vi.fn(), warning: vi.fn() })
}))

const { default: ModEditHealthcareProfessionalSection }
    = await import('~/components/moderation-panel/ModEditHealthcareProfessionalSection.vue')
const { useFacilitiesStore } = await import('~/stores/facilitiesStore')
const { useHealthcareProfessionalsStore } = await import('~/stores/healthcareProfessionalsStore')
const { ModerationScreen, useModerationScreenStore } = await import('~/stores/moderationScreenStore')

const i18n = createI18n({ legacy: false, locale: 'en-US', messages: { 'en-US': enUS }, missingWarn: false })

// Fake row only.
const PROFESSIONAL = {
    id: 'professional-in-url',
    names: [
        { firstName: 'Taro', lastName: 'Example', locale: Locale.EnUs },
        { firstName: '太郎', lastName: '例', locale: Locale.JaJp }
    ],
    additionalCredentials: [],
    degrees: [],
    facilityIds: [],
    gender: Gender.Unknown,
    specialties: [],
    spokenLanguages: [],
    createdDate: '2026-11-01T00:00:00.000Z',
    updatedDate: '2026-11-01T00:00:00.000Z'
} satisfies HealthcareProfessional

async function mountSection(loaded: HealthcareProfessional | undefined) {
    setActivePinia(createPinia())
    useModerationScreenStore().setActiveScreen(ModerationScreen.EditHealthcareProfessional)
    vi.spyOn(useFacilitiesStore(), 'getFacilities').mockResolvedValue(undefined)
    vi.spyOn(useHealthcareProfessionalsStore(), 'loadSelectedHealthcareProfessional').mockResolvedValue(loaded)

    // The section awaits its data in setup, so it renders inside Suspense. Its children stay stubbed.
    const host = defineComponent({
        render: () => h(Suspense, null, { default: () => h(ModEditHealthcareProfessionalSection) })
    })
    const wrapper = mount(host, {
        shallow: true,
        global: {
            plugins: [i18n],
            stubs: { Suspense: false, ModEditHealthcareProfessionalSection: false, ModRecordNotFound: false }
        }
    })
    await flushPromises()
    return wrapper
}

describe('professional edit screen when the professional does not load', () => {
    beforeEach(() => {
        vi.restoreAllMocks()
    })

    it('says the record could not be loaded and shows no form', async () => {
        const wrapper = await mountSection(undefined)

        expect(wrapper.find('[data-testid="mod-record-not-found"]').exists()).toBe(true)
        expect(wrapper.find('.mod-sheet').exists()).toBe(false)
    })

    it('shows the form and no not-found notice once the professional loads', async () => {
        const wrapper = await mountSection(PROFESSIONAL)

        expect(wrapper.find('[data-testid="mod-record-not-found"]').exists()).toBe(false)
        expect(wrapper.find('.mod-sheet').exists()).toBe(true)
    })
})
