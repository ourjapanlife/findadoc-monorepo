import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createI18n } from 'vue-i18n'
import type { HealthcareProfessional } from '@findadoc/graphql'
import enUS from '~/i18n/locales/en.json'

vi.mock('@findadoc/web-base/utils/graphql', () => ({
    gqlClient: { request: vi.fn() },
    graphQLClientRequestWithRetry: vi.fn(() => Promise.resolve({ data: {} }))
}))
vi.mock('~/stores/currentUserAccessStore', () => ({
    useCurrentUserAccessStore: () => ({ hasScope: () => true })
}))

const { default: ModEditFacilityOrProfessionalTopbar }
    = await import('~/components/moderation/ModEditFacilityOrProfessionalTopbar.vue')
const { useHealthcareProfessionalsStore } = await import('~/stores/healthcareProfessionalsStore')
const { ModerationScreen, useModerationScreenStore } = await import('~/stores/moderationScreenStore')

const i18n = createI18n({ legacy: false, locale: 'en-US', messages: { 'en-US': enUS }, missingWarn: false })

function openProfessional(id: string) {
    const store = useHealthcareProfessionalsStore()
    store.selectedHealthcareProfessionalId = id
    // The topbar reads only the id and the names here.
    store.selectedHealthcareProfessionalData = { id, names: [] } as unknown as HealthcareProfessional
}

describe('permanent delete dialog', () => {
    beforeEach(() => {
        setActivePinia(createPinia())
        useModerationScreenStore().setActiveScreen(ModerationScreen.EditHealthcareProfessional)
    })

    it('closes when another professional is opened under it', async () => {
        openProfessional('professional-b')
        const wrapper = mount(ModEditFacilityOrProfessionalTopbar, {
            global: { plugins: [i18n], stubs: { ModCopyId: true, ModArchiveDialog: true, ModHideDialog: true } }
        })
        await wrapper.get('[data-testid="mod-edit-hp-topbar-delete"]').trigger('click')
        await wrapper.get('[data-testid="mod-delete-confirmation"]').setValue('DELETE')
        expect(wrapper.get('[data-testid="mod-delete-confirm"]').attributes('disabled')).toBeUndefined()

        openProfessional('professional-a')
        await wrapper.vm.$nextTick()

        expect(wrapper.find('[data-testid="mod-delete-dialog"]').exists()).toBe(false)
    })
})
