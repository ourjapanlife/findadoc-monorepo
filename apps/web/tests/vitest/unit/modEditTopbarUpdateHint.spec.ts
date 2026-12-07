import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import ModEditFacilityOrProfessionalTopbar from '~/components/moderation-panel/ModEditFacilityOrProfessionalTopbar.vue'
import { provideModerationFormValidation } from '~/composables/useModerationFormValidation'

function hostWithMode(editing: boolean) {
    return defineComponent({
        setup() {
            const form = provideModerationFormValidation()
            form.editing.value = editing
            return () => h(ModEditFacilityOrProfessionalTopbar)
        }
    })
}

describe('ModEditFacilityOrProfessionalTopbar Update hint', () => {
    it('ties the disabled Update buttons to the hint that says to switch to edit', async () => {
        const wrapper = await mountSuspended(hostWithMode(false))
        const hint = wrapper.get('[data-testid="mod-edit-topbar-update-hint"]')
        const hintId = hint.attributes('id')

        expect(hintId).toBeTruthy()
        for (const testId of ['mod-edit-facility-hp-topbar-update', 'mod-edit-facility-hp-topbar-update-and-exit']) {
            const button = wrapper.get(`[data-testid="${testId}"]`)
            expect(button.attributes('disabled')).toBeDefined()
            expect(button.attributes('aria-describedby')).toBe(hintId)
        }
    })

    it('drops the hint and the description in edit mode', async () => {
        const wrapper = await mountSuspended(hostWithMode(true))

        expect(wrapper.find('[data-testid="mod-edit-topbar-update-hint"]').exists()).toBe(false)
        expect(wrapper.get('[data-testid="mod-edit-facility-hp-topbar-update"]').attributes('aria-describedby'))
            .toBeUndefined()
    })
})
