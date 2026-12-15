import jaJP from '../../i18n/locales/ja.json' with { type: 'json' }
import { expect } from '@playwright/test'
import { test } from './fixtures'
import { indexableMarketingPaths } from '../../utils/sitemap'
import { facilityIdFromSlugParam } from '@findadoc/web-base/utils/clinicPath'
import { isFacetSecondSegment, parseLanguageSpecialtySegments } from '../../utils/facetPath'
import { hubSitemapUrls } from '../../utils/hubIndex'
import { unlocalizedPath } from '@findadoc/web-base/utils/localePath'
import { canonicalUrl, socialImageForPath } from '../../utils/seo'
import {
    formatPageTitle,
    CONTACT_EMAIL,
    NPO_LEGAL_NAME,
    NPO_REGISTRATION_NUMBER,
    PAGE_SOCIAL_IMAGES,
    SITE_SITEMAP_URL,
    SITE_SOCIAL_IMAGE,
    SITE_TITLE
} from '@findadoc/web-base/utils/site'
import { jsonLdBlocks } from './jsonLd'

const publicPaths = indexableMarketingPaths()

function facilitiesFromClinicSitemapPaths(clinicPaths: readonly string[]) {
    return clinicPaths.flatMap(path => {
        const parts = path.split('/').filter(Boolean)
        const prefectureEn = parts[1]
        const cityEn = parts[2]
        const slugParam = parts[3]
        const id = facilityIdFromSlugParam(slugParam)
        if (!prefectureEn || !cityEn || !id) {
            return []
        }
        return [{
            id,
            contact: { address: { prefectureEn, cityEn } }
        }]
    })
}

test.describe('Discovery and social meta', () => {
    test('robots.txt is plaintext, disallows private trees, and names the sitemap', async ({ request }) => {
        const response = await request.get('/robots.txt')

        expect(response.status()).toBe(200)
        expect(response.headers()['content-type']).toMatch(/text\/plain/)

        const body = await response.text()
        expect(body).toMatch(/^User-agent:\s+\*/m)
        expect(body).toContain('Disallow: /moderation')
        expect(body).toContain('Disallow: /my-page')
        expect(body).toContain('Disallow: /login')
        expect(body).toContain(`Sitemap: ${SITE_SITEMAP_URL}`)
    })

    test('sitemap.xml lists every public URL and none of the private trees', async ({ request }) => {
        const response = await request.get('/sitemap.xml')

        expect(response.status()).toBe(200)
        expect(response.headers()['content-type']).toMatch(/xml/)

        const body = await response.text()
        expect(body).toMatch(/<urlset\b/)

        const locs = [...body.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/g)]
            .map(match => match[1]?.trim())
            .filter((loc): loc is string => Boolean(loc))
        const paths = [...new Set(locs.map(loc => {
            const pathname = new URL(loc).pathname
            const trimmed = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname || '/'
            return unlocalizedPath(trimmed)
        }))]
        expect(body).toContain('hreflang="ja-JP"')
        expect(body).toContain('hreflang="x-default"')

        const clinicPath = /^\/clinic\/[^/]+\/[^/]+\/.+--.+$/
        const doctorPath = /^\/doctor\/.+--.+$/
        const clinicPaths = paths.filter(path => path.startsWith('/clinic/'))
        const doctorPaths = paths.filter(path => path.startsWith('/doctor/'))
        const publicPathSet = new Set<string>(publicPaths)
        const expectedHubPaths = hubSitemapUrls(facilitiesFromClinicSitemapPaths(clinicPaths))
            .map(url => url.loc)
        const leftoverPaths = paths.filter(path => (
            !path.startsWith('/clinic/')
            && !path.startsWith('/doctor/')
            && !publicPathSet.has(path)
        ))
        const leftoverSet = new Set(leftoverPaths)
        const extraPaths = leftoverPaths.filter(path => !expectedHubPaths.includes(path))

        expect(paths.filter(path => publicPathSet.has(path)).sort()).toEqual([...publicPaths].sort())
        for (const hubPath of expectedHubPaths) {
            expect(leftoverSet.has(hubPath), hubPath).toBe(true)
        }
        for (const path of extraPaths) {
            const parts = path.split('/').filter(Boolean)
            // A facet is `/tokyo/dentistry`, or a language × specialty facet `/tokyo/english-speaking/dentistry`.
            if (parts.length === 3) {
                expect(parseLanguageSpecialtySegments(parts[1] ?? '', parts[2] ?? ''), path).toBeDefined()
                continue
            }
            expect(parts, path).toHaveLength(2)
            expect(isFacetSecondSegment(parts[1] ?? ''), path).toBe(true)
        }
        for (const path of clinicPaths) {
            expect(path).toMatch(clinicPath)
        }
        for (const path of doctorPaths) {
            expect(path).toMatch(doctorPath)
        }
        expect(body).not.toContain(`${new URL(locs[0] ?? 'http://localhost/').origin}/login`)
        expect(body).not.toContain('/my-page')
        expect(body).not.toContain('/moderation')
    })

    test('every social preview image is reachable', async ({ request }) => {
        for (const url of [SITE_SOCIAL_IMAGE, ...Object.values(PAGE_SOCIAL_IMAGES).map(image => image.url)]) {
            const response = await request.get(new URL(url).pathname)
            expect(response.status()).toBe(200)
            expect(response.headers()['content-type']).toMatch(/image\/jpeg/)
        }
        expect(new URL(SITE_SOCIAL_IMAGE).pathname).toBe('/findadoc-social-home.jpg')
    })

    test('every public page has one canonical, Open Graph type/site/locale, and a large Twitter card', async ({ page }) => {
        for (const path of publicPaths) {
            await page.goto(path)

            const canonical = page.locator('link[rel="canonical"]')
            await expect(canonical).toHaveCount(1)
            await expect(canonical).toHaveAttribute('href', canonicalUrl(path))

            await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', canonicalUrl(path))
            await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'website')
            await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute('content', SITE_TITLE)
            await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute('content', 'en_US')
            await expect(page.locator('meta[property="og:image"]')).toHaveCount(1)
            await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', socialImageForPath(path).url)
            await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute('content', '1200')
            await expect(page.locator('meta[property="og:image:height"]')).toHaveAttribute('content', '630')
            await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image')
            await expect(page.locator('meta[name="robots"][content="noindex"]')).toHaveCount(0)

            const blocks = await jsonLdBlocks(page)
            const organization = blocks.find(block => block['@type'] === 'NGO')
            expect(organization?.name).toBe(SITE_TITLE)
            expect(organization?.legalName).toBe(NPO_LEGAL_NAME)
            expect(organization?.email).toBe(CONTACT_EMAIL)
            expect(organization?.identifier).toEqual({
                '@type': 'PropertyValue',
                name: 'Corporate number (法人番号)',
                value: NPO_REGISTRATION_NUMBER
            })
        }
    })

    test('the search page is static HTML in its own language before any script runs', async ({ request }) => {
        const response = await request.get('/ja-JP/search')
        expect(response.status()).toBe(200)

        const html = await response.text()
        expect(html).toMatch(/<html[^>]*\blang="ja-JP"/)
        expect(html).toContain(`<title>${formatPageTitle(jaJP.pageMeta.searchTitle)}</title>`)
        const links = html.match(/<link\b[^>]*>/g) ?? []
        const link = (...attributes: string[]) => links.filter(tag => attributes.every(attribute => tag.includes(attribute)))
        expect(link('rel="canonical"')).toEqual(link('rel="canonical"', `href="${canonicalUrl('/ja-JP/search')}"`))
        expect(link('rel="canonical"')).toHaveLength(1)
        expect(link('hreflang="en-US"', `href="${canonicalUrl('/search')}"`)).toHaveLength(1)
        expect(html).toContain(jaJP.search.pageHeading)
    })
})
