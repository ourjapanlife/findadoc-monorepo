import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { defineComponent, ref } from 'vue'
import { createI18n } from 'vue-i18n'
import { Gender, Locale, PaymentType, type Facility } from '@findadoc/graphql'
import enUS from '~/i18n/locales/en.json'
import DoctorDetails from '~/components/search/DoctorDetails.vue'
import ModProfessionalGenderField from '~/components/moderation-panel/ModProfessionalGenderField.vue'
import { provideModerationFormEditing } from '~/composables/useModerationFormMode'
import type { ProfessionalSearchResult } from '~/utils/clinicPrerender'

const i18n = createI18n({ legacy: false, locale: 'en-US', messages: { 'en-US': enUS }, missingWarn: false })

function professional(gender: Gender): ProfessionalSearchResult {
    return {
        id: 'hp-1',
        names: [
            { firstName: 'Hana', lastName: 'Test', locale: Locale.EnUs },
            { firstName: '花', lastName: 'テスト', locale: Locale.JaJp }
        ],
        degrees: [],
        additionalCredentials: [],
        specialties: [],
        spokenLanguages: [],
        facilityIds: [],
        facilities: [],
        gender,
        createdDate: '2026-12-01T00:00:00.000Z',
        updatedDate: '2026-12-01T00:00:00.000Z'
    } satisfies ProfessionalSearchResult
}

function mountDoctor(gender: Gender) {
    return mount(DoctorDetails, {
        props: { professional: professional(gender) },
        global: { plugins: [i18n], stubs: { NuxtLink: true, ChipTag: true, JapaneseInsuranceNote: true } }
    })
}

describe('doctor page gender (#224)', () => {
    beforeEach(() => {
        setActivePinia(createPinia())
    })

    it('shows a sourced female or male answer as a pill', () => {
        expect(mountDoctor(Gender.Female).get('[data-testid="doctor-gender"]').text()).toBe('Female')
        expect(mountDoctor(Gender.Male).get('[data-testid="doctor-gender"]').text()).toBe('Male')
    })

    it('gives every gender the same neutral chip', () => {
        const female = mountDoctor(Gender.Female).get('[data-testid="doctor-gender"]').classes()
        const male = mountDoctor(Gender.Male).get('[data-testid="doctor-gender"]').classes()

        expect(female).toEqual(male)
        expect(female).not.toContain('chip-primary')
    })

    it('shows nothing when the professional chose not to say or nobody has checked', () => {
        expect(mountDoctor(Gender.Unspecified).find('[data-testid="doctor-gender"]').exists()).toBe(false)
        expect(mountDoctor(Gender.Unknown).find('[data-testid="doctor-gender"]').exists()).toBe(false)
    })

    it('marks the Japanese name as Japanese on an English page', () => {
        const other = mountDoctor(Gender.Female).get('[data-testid="doctor-other-name"]')

        expect(other.text()).toBe('テスト 花')
        expect(other.attributes('lang')).toBe('ja')
    })
})

describe('doctor page clinic card payment (#20)', () => {
    beforeEach(() => {
        setActivePinia(createPinia())
    })

    function mountWithClinic(paymentOptions: Facility['paymentOptions']) {
        const clinic = {
            id: 'facility-1',
            nameEn: 'Test Clinic',
            nameJa: 'テストクリニック',
            paymentOptions,
            contact: { address: { cityEn: 'Minato', prefectureEn: 'Tokyo' } }
        } as Facility
        return mount(DoctorDetails, {
            props: { professional: { ...professional(Gender.Unknown), facilities: [clinic] } },
            global: { plugins: [i18n], stubs: { NuxtLink: true, ChipTag: true, JapaneseInsuranceNote: true } }
        })
    }

    it('lists payment types without brands, so the card stays short', () => {
        const payment = mountWithClinic([
            { paymentType: PaymentType.Cash, paymentBrands: [] },
            { paymentType: PaymentType.CreditCard, paymentBrands: ['Visa'] }
        ]).get('[data-testid="doctor-facility-payment"]').text()

        expect(payment).toBe('Payment Cash, Credit card')
    })

    it('shows nothing when payment is unknown', () => {
        expect(mountWithClinic([]).find('[data-testid="doctor-facility-payment"]').exists()).toBe(false)
    })
})

describe('moderation gender selector (#224)', () => {
    /** Mounts the field inside a parent that supplies the form's editing state, like a moderation form. */
    function mountField(editing: boolean) {
        const Form = defineComponent({
            components: { ModProfessionalGenderField },
            setup() {
                provideModerationFormEditing(editing)
                return { gender: ref(Gender.Unknown) }
            },
            template: '<ModProfessionalGenderField v-model="gender" />'
        })
        return mount(Form, { global: { plugins: [i18n] } })
    }

    it('offers the four answers as pills and picks one', async () => {
        const wrapper = mountField(true)
        const female = wrapper.get('[data-testid="mod-healthcare-professional-section-gender-female"]')

        expect(wrapper.findAll('input[type="radio"]')).toHaveLength(4)
        await female.setValue(true)

        const field = wrapper.findComponent(ModProfessionalGenderField)
        expect(field.emitted('update:modelValue')?.at(-1)).toEqual([Gender.Female])
    })

    it('cannot be changed while the form is in preview', () => {
        const wrapper = mountField(false)

        for (const input of wrapper.findAll('input[type="radio"]')) {
            expect(input.attributes('disabled')).toBeDefined()
        }
    })
})
