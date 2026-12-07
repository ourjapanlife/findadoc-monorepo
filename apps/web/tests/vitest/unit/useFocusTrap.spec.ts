import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { useFocusTrap } from '~/composables/useFocusTrap'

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
})
