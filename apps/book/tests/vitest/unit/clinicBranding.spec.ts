import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, onMounted } from 'vue'
import type { ClinicBranding } from '@findadoc/graphql'
import ClinicBrandedLayout from '~/layouts/default.vue'
import { useClinicBrandedChrome, useClinicBranding } from '~/composables/useClinicBranding'
import {
    CLINIC_BRANDING_FIELDS,
    clinicLogoSrc,
    clinicWordmark,
    patientClinicName
} from '@findadoc/web-base/utils/booking/clinicBranding'
import { siteOrigin } from '@findadoc/web-base/utils/booking/bookUrl'
import { siteUrl } from '~/utils/siteLinks'

const SHOWCASE: ClinicBranding = {
    displayName: 'Multilingual Online Clinic',
    wordmark: { ja: '多言語オンラインクリニック', en: 'Multilingual Online Clinic' },
    logoPath: null,
    primary: '#177A80'
}

describe('clinicWordmark', () => {
    it('shows the Japanese wordmark on Japanese pages and the English one everywhere else', () => {
        expect(clinicWordmark(SHOWCASE, 'ja_JP')).toBe('多言語オンラインクリニック')
        expect(clinicWordmark(SHOWCASE, 'ja')).toBe('多言語オンラインクリニック')
        expect(clinicWordmark(SHOWCASE, 'en_US')).toBe('Multilingual Online Clinic')
        expect(clinicWordmark(SHOWCASE, 'vi_VN')).toBe('Multilingual Online Clinic')
    })

    it('falls back to the other language, then the display name', () => {
        expect(clinicWordmark({ ...SHOWCASE, wordmark: { ja: '日本語だけ', en: null } }, 'fr_FR')).toBe('日本語だけ')
        expect(clinicWordmark({ ...SHOWCASE, wordmark: null, displayName: 'Sakura' }, 'ja_JP')).toBe('Sakura')
    })
})

describe('patientClinicName', () => {
    const names = { clinicName: 'Multilingual Online Clinic', clinicNameJa: '多言語オンラインクリニック' }

    it('shows the Japanese name on Japanese pages and the English one everywhere else', () => {
        expect(patientClinicName(names, 'ja_JP')).toBe('多言語オンラインクリニック')
        expect(patientClinicName(names, 'en_US')).toBe('Multilingual Online Clinic')
        expect(patientClinicName(names, 'zh_CN')).toBe('Multilingual Online Clinic')
    })

    it('falls back to the English name when there is no Japanese one', () => {
        expect(patientClinicName({ clinicName: 'Sakura', clinicNameJa: ' ' }, 'ja_JP')).toBe('Sakura')
        expect(patientClinicName({ clinicName: 'Sakura' }, 'ja_JP')).toBe('Sakura')
    })
})

describe('clinicLogoSrc', () => {
    it('uses a same-origin static path and nothing else', () => {
        expect(clinicLogoSrc({ ...SHOWCASE, logoPath: '/clinic-landings/a/logo.svg' })).toBe('/clinic-landings/a/logo.svg')
        for (const logoPath of ['//evil.example/logo.png', 'javascript:alert(1)', 'https://x.example/a.png', null]) {
            expect(clinicLogoSrc({ ...SHOWCASE, logoPath })).toBeNull()
        }
    })

    it('asks for every branding field the layout reads', () => {
        for (const field of ['displayName', 'wordmark', 'ja', 'en', 'logoPath', 'primary']) {
            expect(CLINIC_BRANDING_FIELDS).toContain(field)
        }
    })
})

describe('the book layout', () => {
    afterEach(() => {
        useClinicBrandedChrome().value = null
    })

    const page = () => h('p', { 'data-testid': 'branded-page' }, 'page')

    it('has Find a Doc\'s header until the page names a branded clinic', async () => {
        const wrapper = await mountSuspended(ClinicBrandedLayout, { slots: { default: page } })

        expect(wrapper.find('[data-testid="book-header"]').exists()).toBe(true)
        expect(wrapper.find('[data-testid="book-site-link"]').attributes('href')).toBe(siteUrl('/', 'en-US'))
        expect(wrapper.find('[data-testid="clinic-branded-header"]').exists()).toBe(false)
        expect(wrapper.find('[data-testid="book-footer"]').exists()).toBe(true)
        expect(wrapper.find('[data-testid="branded-page"]').exists()).toBe(true)
    })

    it('swaps in the clinic wordmark, colour, and credit footer without remounting the page', async () => {
        let pageMounts = 0
        const Page = defineComponent({
            setup() {
                onMounted(() => {
                    pageMounts += 1
                })
                return page
            }
        })
        const wrapper = await mountSuspended(ClinicBrandedLayout, { slots: { default: () => h(Page) } })
        useClinicBranding().show({ branding: SHOWCASE, localeSelector: true })
        await nextTick()

        expect(wrapper.find('[data-testid="book-header"]').exists()).toBe(false)
        expect(wrapper.find('[data-testid="clinic-branded-wordmark"]').text()).toBe('Multilingual Online Clinic')
        expect(wrapper.find('[data-testid="clinic-branded"]').classes()).toContain('clinic-theme')
        // Links to the site leave the book app.
        expect(wrapper.find('[data-testid="book-footer-credit"]').attributes('href')).toBe(siteUrl('/', 'en-US'))
        expect(wrapper.find('[data-testid="book-footer-privacy"]').attributes('href'))
            .toBe(siteUrl('/privacypolicy', 'en-US'))
        // No analytics loads, so there are no cookie settings.
        expect(wrapper.find('[data-testid="clinic-branded-cookie-settings"]').exists()).toBe(false)
        expect(wrapper.find('[data-testid="book-locale-picker"]').exists()).toBe(true)
        // A patient page has no account controls.
        expect(wrapper.find('[data-testid="clinic-branded-sign-out"]').exists()).toBe(false)
        expect(pageMounts).toBe(1)
    })

    it('shows the logo instead of the wordmark when the clinic has one', async () => {
        const wrapper = await mountSuspended(ClinicBrandedLayout, { slots: { default: page } })
        useClinicBranding().show({
            branding: { ...SHOWCASE, logoPath: '/clinic-landings/a/logo.svg' },
            localeSelector: false
        })
        await nextTick()

        const logo = wrapper.find('[data-testid="clinic-branded-logo"]')
        // A logo is a file of the site, so it loads from there.
        expect(logo.attributes('src')).toBe(`${siteOrigin(window.location.host)}/clinic-landings/a/logo.svg`)
        expect(logo.attributes('alt')).toBe('Multilingual Online Clinic')
        expect(wrapper.find('[data-testid="clinic-branded-wordmark"]').exists()).toBe(false)
    })

    it('keeps the next page\'s branding when the previous page clears late', () => {
        const previous = useClinicBranding()
        const next = useClinicBranding()
        previous.show({ branding: SHOWCASE, localeSelector: false })
        next.show({ branding: { ...SHOWCASE, displayName: 'Next' }, localeSelector: true })
        previous.clear()

        expect(useClinicBrandedChrome().value?.chrome.branding.displayName).toBe('Next')
        next.clear()
        expect(useClinicBrandedChrome().value).toBeNull()
    })
})
