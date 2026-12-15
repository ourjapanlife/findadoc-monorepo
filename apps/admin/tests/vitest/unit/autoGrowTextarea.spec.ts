import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { fitTextareaToContent, vAutoGrow } from '~/composables/useAutoGrowTextarea'

/** jsdom does no layout, so the test sets the height the text would need. */
function textareaNeeding(contentHeight: number, visible = true): HTMLTextAreaElement {
    const textarea = document.createElement('textarea')
    Object.defineProperty(textarea, 'scrollHeight', { configurable: true, get: () => contentHeight })
    textarea.getClientRects = () => (visible ? [new DOMRect(0, 0, 300, 40)] : []) as unknown as DOMRectList
    document.body.append(textarea)
    return textarea
}

describe('fitTextareaToContent', () => {
    it('makes the field as tall as its text, borders included', () => {
        const textarea = textareaNeeding(240)
        textarea.style.borderTopWidth = '1px'
        textarea.style.borderBottomWidth = '1px'
        textarea.style.borderStyle = 'solid'

        fitTextareaToContent(textarea)

        expect(textarea.style.height).toBe('242px')
    })

    it('leaves a hidden field alone until it shows', () => {
        const textarea = textareaNeeding(240, false)

        fitTextareaToContent(textarea)

        expect(textarea.style.height).toBe('')
    })
})

describe('v-auto-grow', () => {
    it('refits a read-only field when its value loads, not only while typing', async () => {
        let contentHeight = 40
        const note = ref('')
        const Field = defineComponent({
            directives: { autoGrow: vAutoGrow },
            setup: () => ({ note }),
            template: '<textarea v-model="note" v-auto-grow readonly />'
        })
        const wrapper = mount(Field, { attachTo: document.body })
        const textarea = wrapper.get('textarea').element as HTMLTextAreaElement
        Object.defineProperty(textarea, 'scrollHeight', { configurable: true, get: () => contentHeight })
        textarea.getClientRects = () => [new DOMRect(0, 0, 300, 40)] as unknown as DOMRectList

        contentHeight = 320
        note.value = 'A long moderator note\n'.repeat(12)
        await nextTick()

        expect(textarea.style.height).toBe('320px')
        wrapper.unmount()
    })
})
