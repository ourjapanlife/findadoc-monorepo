import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createI18n } from 'vue-i18n'
import { CareService, FacilityVerificationStatus, type Facility } from '@findadoc/graphql'

const graphQLClientRequestWithRetry = vi.fn()

vi.mock('@findadoc/web-base/utils/graphql', () => ({
    gqlClient: { request: vi.fn() },
    graphQLClientRequestWithRetry: (...args: unknown[]) => graphQLClientRequestWithRetry(...args)
}))

const { useFacilitiesStore } = await import('~/stores/facilitiesStore')
const { default: ModCareServicesField } = await import('~/components/moderation-panel/ModCareServicesField.vue')

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '../../..')
const en = JSON.parse(readFileSync(join(rootDir, 'i18n/locales/en.json'), 'utf8')) as {
    modFacilitySection: Record<string, string>
    careServices: Record<string, string>
}
const i18n = createI18n({
    legacy: false,
    locale: 'en-US',
    messages: { 'en-US': { modFacilitySection: en.modFacilitySection, careServices: en.careServices } },
    missingWarn: false,
    fallbackWarn: false
})

// Fake rows only.
const FACILITY = {
    id: 'facility-care-services-save',
    nameEn: 'Example Clinic',
    nameJa: '例クリニック',
    bookingEnabled: false,
    contact: {
        googleMapsUrl: 'https://maps.google.com/?cid=1',
        phone: '03-0000-0000',
        address: {
            postalCode: '100-0001',
            prefectureEn: 'Tokyo',
            cityEn: 'Chiyoda',
            addressLine1En: '1-1 Example',
            addressLine2En: '',
            prefectureJa: '東京都',
            cityJa: '千代田区',
            addressLine1Ja: '例1-1',
            addressLine2Ja: ''
        }
    },
    healthcareProfessionalIds: [],
    mapLatitude: 35.68,
    mapLongitude: 139.76,
    online: false,
    openingHours: [],
    supportedLanguages: [],
    careServices: [],
    verificationStatus: FacilityVerificationStatus.Unverified,
    createdDate: '2026-11-01T00:00:00.000Z',
    updatedDate: '2026-11-01T00:00:00.000Z'
} satisfies Facility

function deferred<T>() {
    let resolve: (value: T) => void = () => undefined
    let reject: (reason: unknown) => void = () => undefined
    const promise = new Promise<T>((res, rej) => {
        resolve = res
        reject = rej
    })
    return { promise, resolve, reject }
}

function startEditing() {
    const store = useFacilitiesStore()
    store.facilityData = [FACILITY]
    store.selectedFacilityId = FACILITY.id
    store.selectedFacilityData = FACILITY
    store.initializeFacilitySectionValues(FACILITY)
    store.facilitySectionFields.careServices = [CareService.Prep]
    const field = mount(ModCareServicesField, {
        props: { modelValue: store.facilitySectionFields.careServices },
        global: { plugins: [i18n] }
    })
    const checkbox = () => field.get<HTMLInputElement>(`[data-testid="mod-facility-section-care-service-${CareService.Pep}"]`)
    return { store, checkbox }
}

describe('saving care services', () => {
    beforeEach(() => {
        setActivePinia(createPinia())
        graphQLClientRequestWithRetry.mockReset()
    })

    it('locks the service checkboxes until a successful update comes back', async () => {
        const response = deferred<unknown>()
        graphQLClientRequestWithRetry
            .mockImplementationOnce(() => response.promise)
            .mockResolvedValue({ data: { facilities: [], facilitiesTotalCount: 0 } })
        const { store, checkbox } = startEditing()
        expect(checkbox().element.disabled).toBe(false)

        const saving = store.updateFacility()
        await nextTick()
        expect(store.facilityUpdateInFlight).toBe(true)
        expect(checkbox().element.disabled).toBe(true)

        response.resolve({ data: { updateFacility: { ...FACILITY, careServices: [CareService.Prep] } } })
        await saving
        await nextTick()
        expect(store.facilityUpdateInFlight).toBe(false)
        expect(checkbox().element.disabled).toBe(false)
    })

    it('unlocks the service checkboxes when the update fails', async () => {
        const response = deferred<unknown>()
        graphQLClientRequestWithRetry.mockImplementationOnce(() => response.promise)
        const { store, checkbox } = startEditing()

        const saving = store.updateFacility()
        await nextTick()
        expect(checkbox().element.disabled).toBe(true)

        response.reject(new Error('network down'))
        await expect(saving).rejects.toThrow('network down')
        await nextTick()
        expect(store.facilityUpdateInFlight).toBe(false)
        expect(checkbox().element.disabled).toBe(false)
    })
})
