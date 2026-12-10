import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createI18n } from 'vue-i18n'
import { FacilityVerificationStatus, type Facility } from '@findadoc/graphql'
import enUS from '~/i18n/locales/en.json'

vi.mock('@findadoc/web-base/utils/graphql', () => ({
    gqlClient: { request: vi.fn() },
    graphQLClientRequestWithRetry: vi.fn(() => Promise.resolve({ data: {} }))
}))

const { default: ModEditFacilityOrProfessionalTopbar }
    = await import('~/components/moderation-panel/ModEditFacilityOrProfessionalTopbar.vue')
const { useFacilitiesStore } = await import('~/stores/facilitiesStore')
const { ModerationScreen, useModerationScreenStore } = await import('~/stores/moderationScreenStore')

const i18n = createI18n({ legacy: false, locale: 'en-US', messages: { 'en-US': enUS }, missingWarn: false })

// Fake rows only.
const FACILITY = {
    id: 'facility-in-url',
    nameEn: 'Example Clinic',
    nameJa: '例クリニック',
    bookingEnabled: false,
    contact: { googleMapsUrl: 'https://maps.google.com/?cid=1', phone: '03-0000-0000' },
    healthcareProfessionalIds: [],
    online: false,
    openingHours: [],
    supportedLanguages: [],
    careServices: [],
    verificationStatus: FacilityVerificationStatus.Unverified,
    createdDate: '2026-11-01T00:00:00.000Z',
    updatedDate: '2026-11-01T00:00:00.000Z'
} satisfies Facility

function mountTopbar() {
    return mount(ModEditFacilityOrProfessionalTopbar, {
        global: { plugins: [i18n], stubs: { ModCopyId: true, ModArchiveDialog: true, ModHideDialog: true } }
    })
}

function isDisabled(wrapper: ReturnType<typeof mountTopbar>, testId: string) {
    return wrapper.get(`[data-testid="${testId}"]`).attributes('disabled') !== undefined
}

describe('facility edit topbar before the record loads', () => {
    beforeEach(() => {
        setActivePinia(createPinia())
        useModerationScreenStore().setActiveScreen(ModerationScreen.EditFacility)
    })

    it('keeps Hide and Archive disabled until the facility in the URL has loaded', async () => {
        const store = useFacilitiesStore()
        store.selectedFacilityId = FACILITY.id
        store.selectedFacilityData = undefined
        const wrapper = mountTopbar()

        expect(isDisabled(wrapper, 'mod-edit-facility-topbar-hide')).toBe(true)
        expect(isDisabled(wrapper, 'mod-edit-facility-hp-topbar-archive')).toBe(true)

        store.selectedFacilityData = FACILITY
        await wrapper.vm.$nextTick()

        expect(isDisabled(wrapper, 'mod-edit-facility-topbar-hide')).toBe(false)
        expect(isDisabled(wrapper, 'mod-edit-facility-hp-topbar-archive')).toBe(false)
    })

    it('keeps Unhide disabled while the loaded record is another facility', async () => {
        const store = useFacilitiesStore()
        store.selectedFacilityId = FACILITY.id
        store.selectedFacilityData = { ...FACILITY, id: 'facility-opened-before', hiddenAt: '2026-11-02T00:00:00.000Z' }
        const wrapper = mountTopbar()

        expect(isDisabled(wrapper, 'mod-edit-facility-topbar-unhide')).toBe(true)

        store.selectedFacilityData = { ...FACILITY, hiddenAt: '2026-11-02T00:00:00.000Z' }
        await wrapper.vm.$nextTick()

        expect(isDisabled(wrapper, 'mod-edit-facility-topbar-unhide')).toBe(false)
    })

    it('keeps Unarchive disabled while the loaded record is another facility', async () => {
        const store = useFacilitiesStore()
        store.selectedFacilityId = FACILITY.id
        store.selectedFacilityData = { ...FACILITY, id: 'facility-opened-before', archivedAt: '2026-11-02T00:00:00.000Z' }
        const wrapper = mountTopbar()

        expect(isDisabled(wrapper, 'mod-edit-facility-hp-topbar-unarchive')).toBe(true)

        store.selectedFacilityData = { ...FACILITY, archivedAt: '2026-11-02T00:00:00.000Z' }
        await wrapper.vm.$nextTick()

        expect(isDisabled(wrapper, 'mod-edit-facility-hp-topbar-unarchive')).toBe(false)
    })
})
