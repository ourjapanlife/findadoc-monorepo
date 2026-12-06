import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { createI18n } from 'vue-i18n'
import { Gender, Locale, Specialty, type Facility } from '@findadoc/graphql'
import enUS from '~/i18n/locales/en.json'
import DoctorDetails from '~/components/search/DoctorDetails.vue'
import type { ProfessionalSearchResult } from '~/utils/clinicPrerender'
import type { ProfessionalFacetLink } from '~/utils/directoryLinks'

const currentRoute = { path: '/', meta: {} }

mockNuxtImport('useRoute', () => () => currentRoute)

const i18n = createI18n({ legacy: false, locale: 'en-US', messages: { 'en-US': enUS }, missingWarn: false })

const clinic = {
    id: 'facility-1',
    nameEn: 'Test Clinic',
    nameJa: 'テストクリニック',
    paymentOptions: [],
    contact: { address: { cityEn: 'Minato', prefectureEn: 'Tokyo' } }
} as unknown as Facility

const professional = {
    id: 'hp-1',
    names: [
        { firstName: 'Hana', lastName: 'Test', locale: Locale.EnUs },
        { firstName: '花', lastName: 'テスト', locale: Locale.JaJp }
    ],
    degrees: [],
    additionalCredentials: [],
    specialties: [Specialty.Dentistry],
    spokenLanguages: [Locale.EnUs],
    facilityIds: ['facility-1'],
    facilities: [clinic],
    gender: Gender.Unknown,
    createdDate: '2026-12-01T00:00:00.000Z',
    updatedDate: '2026-12-01T00:00:00.000Z'
} satisfies ProfessionalSearchResult

const facetLinks: ProfessionalFacetLink[] = [
    { kind: 'specialty', label: 'Dentistry', specialty: Specialty.Dentistry, path: '/tokyo/dentistry' },
    { kind: 'language', label: 'English', locale: Locale.EnUs, path: '/tokyo/english-speaking' }
]

function linkTargets(pagePath: string): string[] {
    currentRoute.path = pagePath
    const wrapper = mount(DoctorDetails, {
        props: { professional, facetLinks },
        global: { plugins: [i18n], stubs: { NuxtLink: true, ChipTag: true, JapaneseInsuranceNote: true } }
    })
    return wrapper.findAll('nuxt-link-stub, chip-tag-stub').map(link => link.attributes('to') ?? '')
}

describe('doctor page links', () => {
    beforeEach(() => {
        setActivePinia(createPinia())
    })

    it('links the clinic and facets in Japanese from a Japanese doctor page', () => {
        const targets = linkTargets('/ja-JP/doctor/hana-test--hp-1')

        expect(targets.some(target => target.startsWith('/ja-JP/clinic/tokyo/minato/'))).toBe(true)
        expect(targets).toContain('/ja-JP/tokyo/english-speaking')
        expect(targets).toContain('/ja-JP/tokyo/dentistry')
    })

    it('keeps English links on an English doctor page', () => {
        const targets = linkTargets('/doctor/hana-test--hp-1')

        expect(targets.some(target => target.startsWith('/clinic/tokyo/minato/'))).toBe(true)
        expect(targets).toContain('/tokyo/english-speaking')
        expect(targets).toContain('/tokyo/dentistry')
    })
})
