import { afterEach, describe, expect, it, vi } from 'vitest'
import type { RouteLocationNormalized } from 'vue-router'
import { removeInheritedHeadTags } from '~/utils/clinicLanding'

vi.mock('~/composables/useClinicLanding', () => ({
    useClinicLandingMode: () => 'preview',
    useRequestHost: () => ({ host: 'fake-clinic.findadoc.jp', hostname: 'fake-clinic.findadoc.jp' }),
    clinicLandingGate: () => undefined
}))

const CLINIC_HOST = 'fake-clinic.findadoc.jp'

function headWith(html: string): Document {
    const doc = document.implementation.createHTMLDocument('')
    doc.head.innerHTML = html
    return doc
}

describe('removeInheritedHeadTags', () => {
    it('drops Find a Doc hreflang links and keeps the clinic host\'s own', () => {
        const doc = headWith(`
            <link rel="alternate" hreflang="en-US" href="https://www.findadoc.jp/tokyo" data-hid="hreflang-en-US">
            <link rel="alternate" hreflang="x-default" href="https://www.findadoc.jp/" data-hid="hreflang-x-default">
            <link rel="alternate" hreflang="ja-JP" href="https://${CLINIC_HOST}/ja-JP">
            <link rel="canonical" href="https://${CLINIC_HOST}/">
        `)

        removeInheritedHeadTags(doc, CLINIC_HOST)

        expect([...doc.querySelectorAll('link[hreflang]')].map(link => link.getAttribute('href')))
            .toEqual([`https://${CLINIC_HOST}/ja-JP`])
        expect(doc.querySelector('link[rel="canonical"]')).not.toBeNull()
    })

    it('drops a hub\'s breadcrumb and clinic list and keeps the clinic\'s JSON-LD', () => {
        const doc = headWith(`
            <script type="application/ld+json" data-hid="ld-organization">{}</script>
            <script type="application/ld+json" data-hid="ld-breadcrumb">{}</script>
            <script type="application/ld+json" data-hid="ld-item-list">{}</script>
            <script type="application/ld+json" data-hid="ld-clinic-landing">{}</script>
        `)

        removeInheritedHeadTags(doc, CLINIC_HOST)

        expect([...doc.querySelectorAll('script')].map(script => script.dataset.hid))
            .toEqual(['ld-organization', 'ld-clinic-landing'])
    })
})

describe('the clinic host redirect', () => {
    afterEach(() => {
        clearError()
    })

    it('clears the 404 a missing path left, so the clinic renders at /', async () => {
        const { default: clinicHost } = await import('~/middleware/clinic-host.global')
        showError({ statusCode: 404, statusMessage: 'Page not found' })
        expect(useError().value).toBeTruthy()

        const to = { path: '/zzz', fullPath: '/zzz', query: {} } as unknown as RouteLocationNormalized
        await clinicHost(to, to)

        expect(useError().value).toBeFalsy()
    })
})
