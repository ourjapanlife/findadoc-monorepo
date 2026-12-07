import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createI18n } from 'vue-i18n'
import { RelationshipAction, type Relationship } from '@findadoc/graphql'

vi.mock('~/utils/graphqlHelpers', async importOriginal => ({
    ...await importOriginal<typeof import('~/utils/graphqlHelpers')>(),
    fetchHealthcareProfessionalsWithCount: vi.fn(() => Promise.resolve({ filteredSearchResults: [], totalCount: 0 }))
}))

const { default: ModFacilityProfessionalsField } = await import(
    '~/components/moderation-panel/ModFacilityProfessionalsField.vue'
)
const { useFacilitiesStore } = await import('~/stores/facilitiesStore')

const i18n = createI18n({ legacy: false, locale: 'en-US', missingWarn: false, fallbackWarn: false })

const FIRST = 'professional-first'
const SECOND = 'professional-second'
const create = (id: string): Relationship => ({ otherEntityId: id, action: RelationshipAction.Create })

/** A facility being created has no saved links, so every picked doctor is a new link. */
async function mountCreateForm() {
    const wrapper = mount(ModFacilityProfessionalsField, {
        props: {
            linkedIds: [],
            modelValue: [create(FIRST), create(SECOND)],
            'onUpdate:modelValue': (next: Relationship[]) => wrapper.setProps({ modelValue: next })
        },
        global: { plugins: [i18n], stubs: { ModSearchBar: true } }
    })
    await flushPromises()
    return wrapper
}

describe('create facility form, removing a picked doctor', () => {
    beforeEach(() => {
        setActivePinia(createPinia())
    })

    it('drops the doctor from the new facility when its remove button is clicked', async () => {
        const wrapper = await mountCreateForm()

        await wrapper.get(`[data-professional-id="${FIRST}"] [data-testid="mod-facility-professional-remove"]`)
            .trigger('click')

        expect(wrapper.props('modelValue')).toEqual([create(SECOND)])
        expect(wrapper.findAll('[data-testid="mod-facility-professional-row"]')).toHaveLength(1)
    })

    it('leaves the edit form relations alone and offers no undo', async () => {
        const facilitiesStore = useFacilitiesStore()
        const editRelations = [{ otherEntityId: 'professional-on-edit-form', action: RelationshipAction.Delete }]
        facilitiesStore.facilitySectionFields.healthProfessionalsRelations = [...editRelations]
        const wrapper = await mountCreateForm()

        await wrapper.get(`[data-professional-id="${FIRST}"] [data-testid="mod-facility-professional-remove"]`)
            .trigger('click')

        expect(facilitiesStore.facilitySectionFields.healthProfessionalsRelations).toEqual(editRelations)
        expect(wrapper.find('[data-testid="mod-facility-professional-undo"]').exists()).toBe(false)
    })
})
