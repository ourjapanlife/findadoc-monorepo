import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, effectScope, h, nextTick, ref } from 'vue'
import { useFocusTrap } from '@findadoc/web-base/composables/useFocusTrap'

const open = ref(false)

const Dialog = defineComponent({
    setup() {
        const panel = ref<HTMLElement | null>(null)
        const closeButton = ref<HTMLElement | null>(null)
        useFocusTrap(panel, open, { initialFocus: closeButton })
        return () => h('div', [
            h('button', { id: 'opener' }, 'Open'),
            h('div', { ref: panel }, [
                h('button', { ref: closeButton, id: 'close' }, 'Close'),
                h('select', { id: 'field' })
            ])
        ])
    }
})

async function settle() {
    await nextTick()
    await nextTick()
    await nextTick()
}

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
        open.value = false
        document.body.innerHTML = ''
    })

    it('focuses the initial element when the dialog opens', async () => {
        const wrapper = mount(Dialog, { attachTo: document.body })
        wrapper.get<HTMLButtonElement>('#opener').element.focus()

        open.value = true
        await settle()

        expect(document.activeElement?.id).toBe('close')
        wrapper.unmount()
    })

    it('keeps a field the opener focused itself', async () => {
        const wrapper = mount(Dialog, { attachTo: document.body })
        wrapper.get<HTMLButtonElement>('#opener').element.focus()

        open.value = true
        await nextTick()
        wrapper.get<HTMLSelectElement>('#field').element.focus()
        await settle()

        expect(document.activeElement?.id).toBe('field')
        wrapper.unmount()
    })

    it('focuses the initial element when focus fell to the page body', async () => {
        const wrapper = mount(Dialog, { attachTo: document.body })
        const opener = wrapper.get<HTMLButtonElement>('#opener').element
        opener.focus()

        open.value = true
        await nextTick()
        opener.blur()
        await settle()

        expect(document.activeElement?.id).toBe('close')
        wrapper.unmount()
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
