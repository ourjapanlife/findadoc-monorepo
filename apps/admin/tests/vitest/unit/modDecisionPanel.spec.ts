import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'

const { default: ModDecisionPanel } = await import('~/components/moderation/ModDecisionPanel.vue')

async function mountPanel(props: { approveBlockedReason?: string } = {}) {
    const decide = vi.fn().mockResolvedValue(undefined)
    const panel = await mountSuspended(ModDecisionPanel, {
        props: {
            approveLabel: 'Approve',
            rejectLabel: 'Reject',
            noteHelp: 'The claimant sees this note.',
            confirmTitle: 'Approve?',
            confirmMessage: 'Sure?',
            testId: 'decision',
            decide,
            ...props
        }
    })
    return { panel, decide }
}

describe('ModDecisionPanel', () => {
    it('does not reject without a note, and says why', async () => {
        const { panel, decide } = await mountPanel()

        await panel.get('[data-testid="decision-reject"]').trigger('click')
        await flushPromises()

        expect(decide).not.toHaveBeenCalled()
        expect(panel.find('[data-testid="decision-note-error"]').exists()).toBe(true)
        expect(panel.get('[data-testid="decision-note"]').attributes('aria-invalid')).toBe('true')
    })

    it('rejects with the note the moderator wrote', async () => {
        const { panel, decide } = await mountPanel()

        await panel.get('[data-testid="decision-note"]').setValue('The document is for another clinic.')
        await panel.get('[data-testid="decision-reject"]').trigger('click')
        await flushPromises()

        expect(decide).toHaveBeenCalledWith(false, 'The document is for another clinic.')
    })

    it('keeps Approve off and says why while approval is blocked, and Reject stays on', async () => {
        const { panel } = await mountPanel({ approveBlockedReason: 'Check the contact first.' })

        expect(panel.get('[data-testid="decision-approve"]').attributes('disabled')).toBeDefined()
        expect(panel.get('[data-testid="decision-blocked"]').text()).toBe('Check the contact first.')
        expect(panel.get('[data-testid="decision-reject"]').attributes('disabled')).toBeUndefined()
    })
})
