import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { createI18n } from 'vue-i18n'
import { Gender, Locale, RelationshipAction, type HealthcareProfessional } from '@findadoc/graphql'
import enUS from '~/i18n/locales/en.json'

vi.mock('~/utils/graphql', () => ({
    gqlClient: { request: vi.fn() },
    graphQLClientRequestWithRetry: vi.fn(() => Promise.resolve({ data: {} }))
}))

const { default: ModCreateFacilitySection } = await import('~/components/moderation-panel/ModCreateFacilitySection.vue')
const { useFacilitiesStore } = await import('~/stores/facilitiesStore')
const { useHealthcareProfessionalsStore } = await import('~/stores/healthcareProfessionalsStore')

const i18n = createI18n({ legacy: false, locale: 'en-US', messages: { 'en-US': enUS }, missingWarn: false })

// Fake rows only.
function professional(id: string, lastName: string): HealthcareProfessional {
    return {
        id,
        names: [
            { firstName: 'Taro', lastName, locale: Locale.EnUs },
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
    }
}
const FIRST = professional('professional-first', 'Example')
const SECOND = professional('professional-second', 'Sample')
const FIRST_CARD_REMOVE = '[data-testid="healthcare-professional-card-0"] [data-testid="healthcare-professional-card-remove"]'

/** Stands in for the picker: a test picks professionals through its v-model. */
const SearchBarStub = defineComponent({
    name: 'ModSearchBar',
    props: { modelValue: { type: Array, default: () => [] } },
    emits: ['update:modelValue'],
    template: '<div />'
})
const AccordionStub = defineComponent({ name: 'ModAccordion', template: '<div><slot /></div>' })

async function mountWithPickedProfessionals() {
    useHealthcareProfessionalsStore().healthcareProfessionalsData = [FIRST, SECOND]
    const wrapper = mount(ModCreateFacilitySection, {
        shallow: true,
        global: {
            plugins: [i18n],
            stubs: {
                ModAccordion: AccordionStub,
                ModSearchBar: SearchBarStub,
                ModDashboardHealthProfessionalCard: false
            }
        }
    })
    await flushPromises()
    wrapper.findComponent(SearchBarStub).vm.$emit('update:modelValue', [FIRST, SECOND])
    await flushPromises()
    return wrapper
}

describe('create facility form, removing a picked doctor', () => {
    beforeEach(() => {
        setActivePinia(createPinia())
    })

    it('drops the doctor from the new facility when its trash can is clicked', async () => {
        const wrapper = await mountWithPickedProfessionals()
        const facilitiesStore = useFacilitiesStore()
        expect(facilitiesStore.createFacilityFields.healthcareProfessionalIds).toEqual([FIRST.id, SECOND.id])

        await wrapper.get(FIRST_CARD_REMOVE).trigger('click')
        await flushPromises()

        expect(facilitiesStore.createFacilityFields.healthcareProfessionalIds).toEqual([SECOND.id])
        expect(wrapper.findAll('[data-testid^="healthcare-professional-card-remove"]')).toHaveLength(1)
    })

    it('leaves the edit form relations alone and offers no undo', async () => {
        const wrapper = await mountWithPickedProfessionals()
        const facilitiesStore = useFacilitiesStore()
        const editRelations = [{ otherEntityId: 'professional-on-edit-form', action: RelationshipAction.Delete }]
        facilitiesStore.facilitySectionFields.healthProfessionalsRelations = [...editRelations]

        await wrapper.get(FIRST_CARD_REMOVE).trigger('click')
        await flushPromises()

        expect(facilitiesStore.facilitySectionFields.healthProfessionalsRelations).toEqual(editRelations)
        expect(wrapper.find('#undo-remove-related-healthcare-professional-to-facility').exists()).toBe(false)
    })
})
