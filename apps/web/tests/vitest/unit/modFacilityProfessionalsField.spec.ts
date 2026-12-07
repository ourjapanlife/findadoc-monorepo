import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createI18n } from 'vue-i18n'

const fetchHealthcareProfessionalsWithCount = vi.fn()
const toastModerationLoadError = vi.fn()

vi.mock('~/utils/graphqlHelpers', async importOriginal => ({
    ...await importOriginal<typeof import('~/utils/graphqlHelpers')>(),
    fetchHealthcareProfessionalsWithCount: (...args: unknown[]) => fetchHealthcareProfessionalsWithCount(...args)
}))
vi.mock('~/utils/moderationListToast', () => ({
    toastModerationLoadError: (key: string) => toastModerationLoadError(key)
}))

const { default: ModFacilityProfessionalsField } = await import(
    '~/components/moderation-panel/ModFacilityProfessionalsField.vue'
)

const i18n = createI18n({ legacy: false, locale: 'en-US', missingWarn: false, fallbackWarn: false })

function mountField(linkedIds: string[]) {
    return mount(ModFacilityProfessionalsField, {
        props: { linkedIds, modelValue: [] },
        global: { plugins: [i18n], stubs: { ModSearchBar: true } }
    })
}

describe('ModFacilityProfessionalsField', () => {
    beforeEach(() => {
        setActivePinia(createPinia())
        fetchHealthcareProfessionalsWithCount.mockReset()
        toastModerationLoadError.mockReset()
        vi.spyOn(console, 'error').mockImplementation(() => undefined)
    })

    it('says so when the professionals at the clinic cannot be loaded', async () => {
        fetchHealthcareProfessionalsWithCount.mockRejectedValue(new Error('offline'))

        mountField(['00000000-0000-4000-8000-000000000001'])
        await flushPromises()

        expect(toastModerationLoadError).toHaveBeenCalledWith('moderationListErrors.linkedProfessionals')
    })

    it('stays quiet when they load', async () => {
        fetchHealthcareProfessionalsWithCount.mockResolvedValue({ filteredSearchResults: [], totalCount: 0 })

        mountField(['00000000-0000-4000-8000-000000000001'])
        await flushPromises()

        expect(toastModerationLoadError).not.toHaveBeenCalled()
    })
})
