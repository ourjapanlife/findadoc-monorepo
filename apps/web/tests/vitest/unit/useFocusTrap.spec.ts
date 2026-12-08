import { afterEach, describe, expect, it } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { useFocusTrap } from '@findadoc/web-base/composables/useFocusTrap'

function openTrap(onEscape: () => void) {
    const panel = document.createElement('div')
    const input = document.createElement('input')
    input.setAttribute('role', 'combobox')
    panel.append(input)
    document.body.append(panel)

    const scope = effectScope()
    scope.run(() => useFocusTrap(ref(panel), ref(true), { onEscape }))
    return { input, scope }
}

describe('useFocusTrap', () => {
    afterEach(() => {
        document.body.innerHTML = ''
    })

    it('leaves Escape to an open picker list inside the dialog', async () => {
        let closes = 0
        const { input, scope } = openTrap(() => {
            closes += 1
        })
        await nextTick()

        input.setAttribute('aria-expanded', 'true')
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
        expect(closes).toBe(0)

        input.setAttribute('aria-expanded', 'false')
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
        expect(closes).toBe(1)
        scope.stop()
    })
})
