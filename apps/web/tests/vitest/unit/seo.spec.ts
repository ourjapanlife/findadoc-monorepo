import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect } from 'chai'
import {
    canonicalUrl,
    DEFAULT_OG_LOCALE,
    hreflangAlternates,
    isNoindexRoute,
    openGraphLocale,
    robotsDisallowPaths,
    robotsTxt,
    ROBOTS_DISALLOW_PATHS,
    socialImageForPath
} from '@/utils/seo'
import { HUB_PRERENDER_LOCALE_CODES } from '@findadoc/web-base/utils/localePath'
import {
    PAGE_SOCIAL_IMAGES,
    SITE_DEFAULT_TITLE,
    SITE_DESCRIPTION,
    SITE_ORIGIN,
    SITE_SITEMAP_URL,
    SITE_SOCIAL_IMAGE,
    SITE_SOCIAL_IMAGE_ALT,
    SITE_SOCIAL_IMAGE_HEIGHT,
    SITE_SOCIAL_IMAGE_WIDTH
} from '@findadoc/web-base/utils/site'

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '../../..')

function localeFile(code: string): string {
    return join(rootDir, 'i18n/locales', `${code}.json`)
}

function readPublic(filename: string): string {
    return readFileSync(join(rootDir, 'public', filename), 'utf8')
}

function parseRobotsTxt(text: string) {
    const disallows = [...text.matchAll(/^Disallow:\s+(\S+)/gm)].map(match => match[1])
    const sitemap = /^Sitemap:\s+(\S+)/m.exec(text)?.[1]
    return { disallows, sitemap }
}

describe('canonicalUrl', () => {
    it('self-references the production origin, without query strings', () => {
        expect(canonicalUrl('/')).to.equal(`${SITE_ORIGIN}/`)
        expect(canonicalUrl('/about')).to.equal(`${SITE_ORIGIN}/about`)
        expect(canonicalUrl('/about/')).to.equal(`${SITE_ORIGIN}/about`)
        expect(canonicalUrl('/search?specialty=dentistry')).to.equal(`${SITE_ORIGIN}/search`)
        expect(canonicalUrl('/npo#documents')).to.equal(`${SITE_ORIGIN}/npo`)
        expect(canonicalUrl('/ja-JP/about')).to.equal(`${SITE_ORIGIN}/ja-JP/about`)
        expect(canonicalUrl('/ja-JP')).to.equal(`${SITE_ORIGIN}/ja-JP`)
    })
})

describe('hreflangAlternates', () => {
    it('lists every locale plus x-default on the unprefixed URL', () => {
        const alternates = hreflangAlternates('/ja-JP/about')
        const byLang = Object.fromEntries(alternates.map(alternate => [alternate.hreflang, alternate.href]))

        expect(byLang['en-US']).to.equal(`${SITE_ORIGIN}/about`)
        expect(byLang['ja-JP']).to.equal(`${SITE_ORIGIN}/ja-JP/about`)
        expect(byLang['x-default']).to.equal(`${SITE_ORIGIN}/about`)
        expect(alternates).to.have.length(14)
    })

    it('lists only the generated directory locales', () => {
        const alternates = hreflangAlternates('/zh-CN/clinic/tokyo/shibuya/clinic--abc')
        const byLang = Object.fromEntries(alternates.map(alternate => [alternate.hreflang, alternate.href]))

        expect(byLang['en-US']).to.equal(`${SITE_ORIGIN}/clinic/tokyo/shibuya/clinic--abc`)
        expect(byLang['ja-JP']).to.equal(`${SITE_ORIGIN}/ja-JP/clinic/tokyo/shibuya/clinic--abc`)
        expect(byLang).to.not.have.property('zh-CN')
        expect(byLang['x-default']).to.equal(`${SITE_ORIGIN}/clinic/tokyo/shibuya/clinic--abc`)
        expect(alternates).to.have.length(3)
    })

    it('lists the wider hub locales on a hub page', () => {
        const alternates = hreflangAlternates('/ko-KR/tokyo/dentistry')

        expect(alternates.map(alternate => alternate.hreflang))
            .to.deep.equal([...HUB_PRERENDER_LOCALE_CODES, 'x-default'])
        expect(alternates.find(alternate => alternate.hreflang === 'zh-CN')?.href)
            .to.equal(`${SITE_ORIGIN}/zh-CN/tokyo/dentistry`)
    })
})

describe('openGraphLocale', () => {
    it('converts vue-i18n codes to the Open Graph underscore form', () => {
        expect(openGraphLocale('en-US')).to.equal(DEFAULT_OG_LOCALE)
        expect(openGraphLocale('ja-JP')).to.equal('ja_JP')
        expect(openGraphLocale('en_US')).to.equal('en_US')
    })
})

describe('isNoindexRoute', () => {
    it('matches the robots.txt disallow prefixes, including nested paths', () => {
        expect(isNoindexRoute('/moderation')).to.equal(true)
        expect(isNoindexRoute('/my-page')).to.equal(true)
        expect(isNoindexRoute('/my-page/edit-facility/1')).to.equal(true)
        expect(isNoindexRoute('/login')).to.equal(true)
        expect(isNoindexRoute('/about')).to.equal(false)
        expect(isNoindexRoute('/u/someone')).to.equal(false)
        expect(isNoindexRoute('/search')).to.equal(false)
        expect(isNoindexRoute('/search?specialty=dentistry')).to.equal(true)
        expect(isNoindexRoute('/search', { specialty: 'dentistry' })).to.equal(true)
        expect(isNoindexRoute('/search?facility=abc')).to.equal(true)
        expect(isNoindexRoute('/search?page=2')).to.equal(true)
        // Every /search filter word, the more filters included.
        for (const query of ['group=dental', 'region=kanto', 'sort=near', 'type=doctor', 'gender=female',
                             'insurance=accepted', 'payment=cash']) {
            expect(isNoindexRoute(`/search?${query}`), query).to.equal(true)
        }
        expect(isNoindexRoute('/tokyo/female-doctors')).to.equal(false)
        expect(isNoindexRoute('/search', { specialty: ['', 'dentistry'] })).to.equal(true)
        expect(isNoindexRoute('/404')).to.equal(true)
        expect(isNoindexRoute('/ja-JP/my-page')).to.equal(true)
        expect(isNoindexRoute('/ja-JP/my-page/edit-facility/1')).to.equal(true)
        expect(isNoindexRoute('/ja-JP/about')).to.equal(false)
        expect(isNoindexRoute('/ja-JP/search?specialty=dentistry')).to.equal(true)
        expect(isNoindexRoute('/clinic/tokyo/shibuya/clinic--abc')).to.equal(false)
        expect(isNoindexRoute('/ja-JP/clinic/tokyo/shibuya/clinic--abc')).to.equal(false)
        expect(isNoindexRoute('/ja-JP/tokyo')).to.equal(false)
        expect(isNoindexRoute('/zh-CN/clinic/tokyo/shibuya/clinic--abc')).to.equal(true)
        expect(isNoindexRoute('/zh-CN/tokyo')).to.equal(false)
        expect(isNoindexRoute('/ko-KR/tokyo/dentistry')).to.equal(false)
        expect(isNoindexRoute('/ne-NP/tokyo')).to.equal(true)
        expect(isNoindexRoute('/zh-CN/doctor/aiko-tanaka--p1')).to.equal(true)
        expect(isNoindexRoute('/zh-CN/book/abc')).to.equal(true)
        expect(isNoindexRoute('/zh-CN/about')).to.equal(false)
        expect(isNoindexRoute('/clinic/multilingual-online-clinic')).to.equal(true)
        expect(isNoindexRoute('/ja-JP/clinic/multilingual-online-clinic')).to.equal(true)
        expect(isNoindexRoute('/clinic/multilingual-online-clinic', undefined, 'public')).to.equal(false)
        expect(isNoindexRoute('/ja-JP/clinic/multilingual-online-clinic', undefined, 'preview')).to.equal(true)
        expect(isNoindexRoute('/clinic/tokyo/minato/other--abc')).to.equal(false)
    })
})

describe('robots.txt', () => {
    it('disallows the private prefixes and points at the sitemap URL', () => {
        const { disallows, sitemap } = parseRobotsTxt(readPublic('robots.txt'))

        expect(readPublic('robots.txt')).to.equal(robotsTxt())
        expect(disallows.filter((path, index) => disallows.indexOf(path) === index))
            .to.deep.equal(robotsDisallowPaths())
        expect(robotsDisallowPaths().slice(0, ROBOTS_DISALLOW_PATHS.length)).to.deep.equal([...ROBOTS_DISALLOW_PATHS])
        expect(disallows).to.include('/ja-JP/my-page')
        expect(readPublic('robots.txt')).to.include('User-agent: OAI-SearchBot')
        expect(readPublic('robots.txt')).to.include('User-agent: PerplexityBot')
        expect(readPublic('robots.txt')).to.include('User-agent: ClaudeBot')
        expect(readPublic('robots.txt')).to.include('User-agent: Google-Extended')
        expect(sitemap).to.equal(SITE_SITEMAP_URL)
    })
})

/** Width and height from a baseline or progressive JPEG's start-of-frame marker. */
function jpegSize(bytes: Buffer): { width: number, height: number } {
    let offset = 2
    while (offset < bytes.length) {
        const marker = bytes.readUInt16BE(offset)
        const length = bytes.readUInt16BE(offset + 2)
        if (marker === 0xFFC0 || marker === 0xFFC2) {
            return { height: bytes.readUInt16BE(offset + 5), width: bytes.readUInt16BE(offset + 7) }
        }
        offset += 2 + length
    }
    throw new Error('no start-of-frame marker')
}

describe('social preview assets', () => {
    const imageUrls = [SITE_SOCIAL_IMAGE, ...Object.values(PAGE_SOCIAL_IMAGES).map(image => image.url)]

    it('serves the Open Graph image from the publish root', () => {
        expect(existsSync(join(rootDir, 'public', 'findadoc-social-home.jpg'))).to.equal(true)
        expect(SITE_SOCIAL_IMAGE).to.equal(`${SITE_ORIGIN}/findadoc-social-home.jpg`)
        // Kept so links that already point at the old name still get an image.
        expect(existsSync(join(rootDir, 'public', 'findadoc-social.jpg'))).to.equal(true)
    })

    it('ships every card at exactly 1200×630, the size social platforms expect', () => {
        for (const url of imageUrls) {
            const file = join(rootDir, 'public', new URL(url).pathname)
            expect(jpegSize(readFileSync(file)), url).to.deep.equal({
                width: SITE_SOCIAL_IMAGE_WIDTH,
                height: SITE_SOCIAL_IMAGE_HEIGHT
            })
        }
    })

    it('gives /about, /submit, and /insurance their own card in every locale, and every other page the site card', () => {
        expect(socialImageForPath('/about').url).to.equal(`${SITE_ORIGIN}/findadoc-social-about.jpg`)
        expect(socialImageForPath('/ja-JP/about').url).to.equal(`${SITE_ORIGIN}/findadoc-social-about.jpg`)
        expect(socialImageForPath('/submit/').url).to.equal(`${SITE_ORIGIN}/findadoc-social-submit.jpg`)
        expect(socialImageForPath('/ko-KR/insurance').url).to.equal(`${SITE_ORIGIN}/findadoc-social-insurance.jpg`)
        expect(socialImageForPath('/').url).to.equal(SITE_SOCIAL_IMAGE)
        expect(socialImageForPath('/search?lang=en').url).to.equal(SITE_SOCIAL_IMAGE)
    })

    it('names the card alt text with an i18n key, so each locale reads it in its own language', () => {
        type Messages = { socialImage: Record<string, string> }
        const read = (code: string) => JSON.parse(readFileSync(localeFile(code), 'utf8')) as Messages
        const enMessages = read('en')
        const jaMessages = read('ja')
        const alt = (messages: Messages, key: string) =>
            messages.socialImage[key.replace('socialImage.', '')]
        expect(socialImageForPath('/ja-JP/insurance').altKey).to.equal('socialImage.insuranceAlt')
        expect(alt(enMessages, socialImageForPath('/').altKey)?.replace('{site}', 'Find a Doc, Japan'))
            .to.equal(SITE_SOCIAL_IMAGE_ALT)
        for (const image of [socialImageForPath('/'), ...Object.values(PAGE_SOCIAL_IMAGES)]) {
            expect(alt(jaMessages, image.altKey)).to.be.a('string').and.not.equal(alt(enMessages, image.altKey))
        }
    })

    it('keeps the shell description short enough for a social preview', () => {
        expect(SITE_DESCRIPTION.length).to.be.at.most(125)
    })

    it('gives the shell a 50–60 character title that already carries the brand', () => {
        expect(SITE_DEFAULT_TITLE.length).to.be.within(50, 60)
    })
})

describe('inert Nuxt 2 head leftovers', () => {
    it('does not keep hid keys in nuxt.config or a pages/_headers file', () => {
        const nuxtConfig = readFileSync(join(rootDir, 'nuxt.config.ts'), 'utf8')
        expect(nuxtConfig).to.not.match(/\bhid\s*:/)
        expect(existsSync(join(rootDir, 'pages', '_headers'))).to.equal(false)
    })
})

describe('prerender HTML layout', () => {
    it('writes extensionful files so slashless canonicals stay 200', () => {
        const nuxtConfig = readFileSync(join(rootDir, 'nuxt.config.ts'), 'utf8')
        const prerender = nitroPrerenderBlock(nuxtConfig)

        expect(prerender).to.match(/autoSubfolderIndex:\s*false\b/)
        expect(prerender).to.match(/crawlLinks:\s*false\b/)
        expect(prerender).not.to.match(/autoSubfolderIndex:\s*true\b/)
        expect(canonicalUrl('/about/')).to.equal(`${SITE_ORIGIN}/about`)
        expect(canonicalUrl('/tokyo/')).to.equal(`${SITE_ORIGIN}/tokyo`)
    })

    it('SSR-renders 404.html from error.vue instead of an empty SPA shell', () => {
        const nuxtConfig = readFileSync(join(rootDir, 'nuxt.config.ts'), 'utf8')
        const page404 = readFileSync(join(rootDir, 'pages', '404.vue'), 'utf8')

        // Nuxt's default 404.html is an empty shell. prerenderErrorPages writes
        // error.vue into that file so Amplify's catch-all serves real HTML.
        expect(nuxtConfig).to.match(/prerenderErrorPages:\s*true\b/)
        // A prerendered `/404` page would overwrite that file (autoSubfolderIndex:
        // false) with the page route, so it stays off the generate list.
        expect(nitroPrerenderBlock(nuxtConfig)).to.not.match(/['"]\/404['"]/)
        // Direct /404 visits must not nest error-layout inside the default chrome.
        expect(page404).to.match(/layout:\s*false\b/)
        expect(page404).to.match(/name=["']error-layout["']/)
    })

    it('marks the error layout noindex itself, because error.vue skips the app.vue head', () => {
        const errorPage = readFileSync(join(rootDir, 'error.vue'), 'utf8')
        const errorLayout = readFileSync(join(rootDir, 'layouts', 'errorLayout.vue'), 'utf8')

        expect(errorPage).to.match(/name=["']error-layout["']/)
        expect(errorLayout).to.match(/name:\s*'robots',\s*content:\s*'noindex',\s*key:\s*'robots'/)
    })

    it('gives the error layout a description in the page locale, not the English site default', () => {
        const errorLayout = readFileSync(join(rootDir, 'layouts', 'errorLayout.vue'), 'utf8')

        const localized = String.raw`,\s*content:\s*\(\)\s*=>\s*t\('errorPage\.description'\)`
        expect(errorLayout).to.match(new RegExp(String.raw`name:\s*'description'${localized}`))
        expect(errorLayout).to.match(new RegExp(String.raw`property:\s*'og:description'${localized}`))
        expect(errorLayout).to.match(new RegExp(String.raw`name:\s*'twitter:description'${localized}`))
    })
})

/** `nitro.prerender { … }` with comment lines removed, so this cannot pass on comment text. */
function nitroPrerenderBlock(nuxtConfig: string): string {
    const code = nuxtConfig
        .split('\n')
        .filter(line => {
            const trimmed = line.trim()
            return trimmed.length > 0
              && !trimmed.startsWith('//')
              && !trimmed.startsWith('/*')
              && !trimmed.startsWith('*')
        })
        .join('\n')

    const nitroStart = code.search(/^\s*nitro:\s*\{/m)
    if (nitroStart < 0) {
        return ''
    }

    const fromNitro = code.slice(nitroStart)
    const prerenderStart = fromNitro.search(/prerender:\s*\{/)
    if (prerenderStart < 0) {
        return ''
    }

    const fromPrerender = fromNitro.slice(prerenderStart)
    const open = fromPrerender.indexOf('{')
    let depth = 0
    for (let index = open; index < fromPrerender.length; index++) {
        if (fromPrerender[index] === '{') {
            depth++
        } else if (fromPrerender[index] === '}') {
            depth--
            if (depth === 0) {
                return fromPrerender.slice(open + 1, index)
            }
        }
    }

    return ''
}
