import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import Footer from '~/components/common/Footer.vue'
import OpenMapsButton from '@findadoc/web-base/components/common/OpenMapsButton.vue'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const WEB_DIR = join(dirname(fileURLToPath(import.meta.url)), '../../..')
const EN_PATH = join(WEB_DIR, '../../packages/web-base/i18n/locales/en.json')
const HINT = (JSON.parse(readFileSync(EN_PATH, 'utf8')) as { common: { opensInNewTab: string } }).common.opensInNewTab

describe('links that open a new tab', () => {
    it('say so in the footer, and keep noopener noreferrer', async () => {
        const wrapper = await mountSuspended(Footer)
        const links = wrapper.findAll('a[target="_blank"]')

        expect(links.length).toBeGreaterThan(0)
        for (const link of links) {
            expect(link.text()).toContain(HINT)
            expect(link.attributes('rel')).toBe('noopener noreferrer')
        }
    })

    it('say so on the Open in Google Maps button', async () => {
        const wrapper = await mountSuspended(OpenMapsButton, { props: { href: 'https://maps.google.com/?q=1' } })

        expect(wrapper.get('a').text()).toContain(HINT)
    })

    it('say so in every component, page, and layout that opens one', () => {
        const files = ['components', 'pages', 'layouts'].flatMap(dir => readdirSync(join(WEB_DIR, dir), { recursive: true })
            .map(String)
            .filter(name => name.endsWith('.vue'))
            .map(name => join(WEB_DIR, dir, name)))
        const missing = files.filter(file => {
            const source = readFileSync(file, 'utf8')
            return source.includes('target="_blank"') && !source.includes('common.opensInNewTab')
        })

        expect(missing).toEqual([])
    })
})
