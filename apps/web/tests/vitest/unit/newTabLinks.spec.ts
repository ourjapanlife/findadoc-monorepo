import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import Footer from '~/components/common/Footer.vue'
import OpenMapsButton from '~/components/common/OpenMapsButton.vue'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const EN_PATH = join(dirname(fileURLToPath(import.meta.url)), '../../../i18n/locales/en.json')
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
})
