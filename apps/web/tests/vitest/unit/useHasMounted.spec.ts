/// <reference types="vitest/globals" />
import { expect } from 'chai'
import { createSSRApp, defineComponent, h, nextTick } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { useHasMounted } from '~/composables/useHasMounted'

const LoginSlot = defineComponent({
    setup() {
        const hasMounted = useHasMounted()
        return () => h('nav', hasMounted.value ? [h('a', { href: '/login' }, 'Login')] : [])
    }
})

describe('useHasMounted', () => {
    it('renders browser-only markup after hydration, not in the server HTML', async () => {
        const html = await renderToString(createSSRApp(LoginSlot))
        expect(html).to.equal('<nav></nav>')

        const container = document.createElement('div')
        container.innerHTML = html
        const errors: unknown[] = []
        const app = createSSRApp(LoginSlot)
        app.config.warnHandler = message => errors.push(message)
        app.mount(container)
        expect(errors).to.deep.equal([])

        await nextTick()
        expect(container.innerHTML).to.equal('<nav><a href="/login">Login</a></nav>')
        app.unmount()
    })
})
