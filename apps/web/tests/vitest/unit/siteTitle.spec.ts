import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect } from 'chai'
import {
    isEntityRoute,
    isUntitledRoute,
    PAGE_META_TITLE_ROUTES,
    pageDescriptionKeyForPath,
    pageMetaI18nKey,
    pageTitleKeyForPath
} from '@/utils/pageTitles'
import {
    formatPageTitle,
    headingDocumentTitle,
    PAGE_TITLE_MAX,
    placeKeepingTitle,
    SITE_TITLE,
    titleDisplayWidth
} from '@/utils/site'

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '../../..')
const localesDir = join(rootDir, 'i18n/locales')
const pagesDir = join(rootDir, 'pages')

function listVuePages(dir: string, prefix = ''): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
        const relative = prefix ? `${prefix}/${entry.name}` : entry.name
        if (entry.isDirectory()) {
            return listVuePages(join(dir, entry.name), relative)
        }
        return relative.endsWith('.vue') ? [relative] : []
    })
}

function vuePageFileToRoute(relativeToPagesDir: string): string {
    const withoutExt = relativeToPagesDir.replace(/\\/g, '/').replace(/\.vue$/, '')
    if (withoutExt === 'index') {
        return '/'
    }
    return `/${withoutExt.replace(/\/index$/, '')}`
}

describe('formatPageTitle', () => {
    it('falls back to the brand when the page has no title', () => {
        expect(formatPageTitle()).to.equal(SITE_TITLE)
        expect(formatPageTitle('')).to.equal(SITE_TITLE)
        expect(formatPageTitle('   ')).to.equal(SITE_TITLE)
        expect(formatPageTitle(null)).to.equal(SITE_TITLE)
    })

    it('does not double the brand name', () => {
        expect(formatPageTitle(SITE_TITLE)).to.equal(SITE_TITLE)
        expect(formatPageTitle(`About us · ${SITE_TITLE}`)).to.equal(`About us · ${SITE_TITLE}`)
    })

    it('wraps a page title with the brand', () => {
        expect(formatPageTitle('About us')).to.equal(`About us · ${SITE_TITLE}`)
    })

    it('drops the brand rather than push a long title past the limit', () => {
        const heading = 'English-Speaking Doctors and Clinics in Tokyo'

        expect(formatPageTitle(heading)).to.equal(heading)
    })

    it('measures Japanese, Chinese, and Korean titles by their width', () => {
        const titles = [
            '千葉県の糖尿病・内分泌内科｜外国語対応のクリニック',
            '秋田県的眼科医生（眼科手术医生）｜提供外语服务的诊所',
            'Aichi의 정신건강의학과 전문의: 외국어 진료 가능 병원'
        ]

        for (const title of titles) {
            expect(title.length + ` · ${SITE_TITLE}`.length, title).to.be.at.most(PAGE_TITLE_MAX)
            expect(formatPageTitle(title)).to.equal(title)
        }
        expect(formatPageTitle('東京都の歯科')).to.equal(`東京都の歯科 · ${SITE_TITLE}`)
    })
})

describe('titleDisplayWidth', () => {
    it('counts full-width characters as two and Latin ones as one', () => {
        expect(titleDisplayWidth('Tokyo')).to.equal(5)
        expect(titleDisplayWidth('東京都')).to.equal(6)
        expect(titleDisplayWidth('서울')).to.equal(4)
        expect(titleDisplayWidth('（港区）')).to.equal(8)
        expect(titleDisplayWidth('Tiếng Việt')).to.equal(10)
    })
})

describe('placeKeepingTitle', () => {
    const short = (prefecture: string, language: string) => (specialty: string) => (
        `${specialty} in ${prefecture} (${language})`
    )

    it('keeps a heading that fits', () => {
        const heading = 'English-Speaking Dentistry in Tokyo'

        expect(placeKeepingTitle(heading, short('Tokyo', 'English'), 'Dentistry')).to.equal(heading)
    })

    it('uses the short form instead of cutting off the place', () => {
        const title = placeKeepingTitle(
            'English-Speaking Physical Medicine and Rehabilitation in Fukuoka',
            short('Fukuoka', 'English'),
            'Physical Medicine and Rehabilitation'
        )

        expect(title).to.equal('Physical Medicine and Rehabilitation in Fukuoka (English)')
        expect(title.length).to.be.at.most(PAGE_TITLE_MAX)
    })

    it('shortens the specialty, never the place, when the short form is still too long', () => {
        const title = placeKeepingTitle(
            'Portuguese-Speaking Physical Medicine and Rehabilitation in Kagoshima',
            short('Kagoshima', 'Portuguese'),
            'Physical Medicine and Rehabilitation'
        )

        expect(title).to.equal('Physical Medicine and… in Kagoshima (Portuguese)')
        expect(title.length).to.be.at.most(PAGE_TITLE_MAX)
    })

    it('gives different prefectures different titles', () => {
        const titles = ['Tokyo', 'Fukuoka', 'Hokkaido'].map(place => placeKeepingTitle(
            `Bác sĩ Chấn thương chỉnh hình có bác sĩ nói Tiếng Anh tại ${place}`,
            specialty => `${specialty} tại ${place} (Tiếng Anh)`,
            'Bác sĩ Chấn thương chỉnh hình'
        ))

        expect(new Set(titles).size).to.equal(3)
        expect(titles.every(title => !title.endsWith('…'))).to.equal(true)
    })
})

describe('headingDocumentTitle', () => {
    it('keeps a search-phrased facet heading whole', () => {
        const heading = 'Dentistry in Tokyo: Clinics with Multilingual Doctors'

        expect(headingDocumentTitle(heading)).to.equal(heading)
        expect(formatPageTitle(headingDocumentTitle(heading))).to.equal(heading)
    })

    it('cuts a heading past the limit with an ellipsis', () => {
        const title = headingDocumentTitle('a'.repeat(PAGE_TITLE_MAX + 5))

        expect(title).to.have.length(PAGE_TITLE_MAX)
        expect(title.endsWith('…')).to.equal(true)
    })

    it('cuts a long heading at a word, never inside one', () => {
        const heading = 'Physical Medicine and Rehabilitation in Fukuoka with English-Speaking Doctors'
        const title = headingDocumentTitle(heading)

        expect(title.length).to.be.at.most(PAGE_TITLE_MAX)
        expect(title).to.equal('Physical Medicine and Rehabilitation in Fukuoka with…')
    })

    it('keeps the clause before the colon when the whole heading is too long', () => {
        const heading = 'Physical Medicine and Rehabilitation in Tokyo: Clinics with Multilingual Doctors'

        expect(headingDocumentTitle(heading)).to.equal('Physical Medicine and Rehabilitation in Tokyo')
    })

    it('keeps the language in a long English language and specialty title', () => {
        const en = JSON.parse(readFileSync(join(localesDir, 'en.json'), 'utf-8')) as {
            hubPage: { languageSpecialtyHeading: string }
        }
        const heading = en.hubPage.languageSpecialtyHeading
            .replace('{language}', 'English')
            .replace('{specialty}', 'Physical Medicine and Rehabilitation')
            .replace('{prefecture}', 'Kagoshima')

        expect(headingDocumentTitle(heading)).to.include('English-Speaking')
    })

    it('cuts text with no spaces where the limit falls, by width', () => {
        const title = headingDocumentTitle('東'.repeat(PAGE_TITLE_MAX + 5))

        expect(title).to.equal(`${'東'.repeat(PAGE_TITLE_MAX / 2 - 1)}…`)
        expect(titleDisplayWidth(title)).to.be.at.most(PAGE_TITLE_MAX)
    })
})

describe('pageMeta titles', () => {
    const localeFiles = readdirSync(localesDir).filter(name => name.endsWith('.json'))
    const en = JSON.parse(readFileSync(join(localesDir, 'en.json'), 'utf-8')) as {
        pageMeta: Record<string, string>
    }

    // A page title too long for the brand would lose it in formatPageTitle; these pages keep the brand.
    it('keeps English titles under 60 characters once branded', () => {
        for (const [key, title] of Object.entries(en.pageMeta)) {
            expect(formatPageTitle(title), key).to.equal(`${title} · ${SITE_TITLE}`)
            expect(formatPageTitle(title).length, key).to.be.at.most(60)
        }
    })

    // Too wide to carry the brand. Each entry fails this test once its translation is short enough.
    const TOO_WIDE_FOR_BRAND = new Set(['ja.json aboutTitle'])

    it('keeps every locale\'s titles within 60 half-width characters once branded', () => {
        for (const fileName of localeFiles) {
            const locale = JSON.parse(readFileSync(join(localesDir, fileName), 'utf-8')) as {
                pageMeta: Record<string, string>
            }

            for (const [key, title] of Object.entries(locale.pageMeta)) {
                const label = `${fileName} ${key}`
                const branded = `${title} · ${SITE_TITLE}`
                if (TOO_WIDE_FOR_BRAND.has(label)) {
                    expect(titleDisplayWidth(branded), label).to.be.above(PAGE_TITLE_MAX)
                    expect(formatPageTitle(title), label).to.equal(title)
                    continue
                }
                expect(formatPageTitle(title), label).to.equal(branded)
                expect(titleDisplayWidth(formatPageTitle(title)), `${label}: ${branded}`).to.be.at.most(60)
            }
        }
    })

    it('keeps every English page description short enough for a social preview', () => {
        const messages: unknown = JSON.parse(readFileSync(join(localesDir, 'en.json'), 'utf-8'))
        for (const [key, path] of Object.entries(PAGE_META_TITLE_ROUTES)) {
            const descriptionKey = pageDescriptionKeyForPath(path)
            if (descriptionKey === undefined) {
                continue
            }
            const description = descriptionKey.split('.').reduce<unknown>(
                (node, part) => (typeof node === 'object' && node !== null ? Reflect.get(node, part) : undefined),
                messages
            )
            expect(description, `${key}: ${descriptionKey}`).to.be.a('string')
            expect(String(description).length, `${key}: ${String(description)}`).to.be.at.most(125)
        }
    })

    it('assigns every pageMeta key to a real page, and every page to a title or an explicit skip', () => {
        expect(Object.keys(en.pageMeta).sort()).to.deep.equal(Object.keys(PAGE_META_TITLE_ROUTES).sort())

        const pageFiles = listVuePages(pagesDir)

        for (const file of pageFiles) {
            const route = vuePageFileToRoute(file)
            const titled = pageTitleKeyForPath(route) !== undefined
            const skipped = isUntitledRoute(route)
            const entity = isEntityRoute(route)
            expect(
                titled || skipped || entity,
                `${file} (${route}) needs an entry in PAGE_META_TITLE_ROUTES, an untitled prefix, or an entity prefix`
            ).to.equal(true)
        }

        for (const [key, route] of Object.entries(PAGE_META_TITLE_ROUTES)) {
            const candidates = route === '/'
                ? ['index.vue']
                : [`${route.slice(1)}.vue`, `${route.slice(1)}/index.vue`]
            const found = candidates.some(candidate => pageFiles.includes(candidate))
            expect(found, `${key} maps to ${route}, but ${candidates.join(' or ')} is missing`).to.equal(true)
        }
    })
})

describe('pageTitleKeyForPath', () => {
    it('resolves titled routes, including a trailing slash', () => {
        expect(pageTitleKeyForPath('/about')).to.equal('aboutTitle')
        expect(pageTitleKeyForPath('/about/')).to.equal('aboutTitle')
        expect(pageTitleKeyForPath('/')).to.equal('homeTitle')
        expect(pageTitleKeyForPath('/ja-JP/about')).to.equal('aboutTitle')
        expect(pageTitleKeyForPath('/ja-JP')).to.equal('homeTitle')
    })

    it('returns undefined for untitled and unknown routes', () => {
        expect(pageTitleKeyForPath('/my-page')).to.equal(undefined)
        expect(pageTitleKeyForPath('/login')).to.equal(undefined)
        expect(pageTitleKeyForPath('/clinic/tokyo/nakano/a-one--f1')).to.equal(undefined)
        expect(pageTitleKeyForPath('/doctor/aiko-tanaka--p1')).to.equal(undefined)
        expect(pageTitleKeyForPath('/not-a-page')).to.equal(undefined)
    })
})

describe('isEntityRoute', () => {
    it('treats clinic and doctor detail URLs as entity pages that own their titles', () => {
        expect(isEntityRoute('/clinic')).to.equal(true)
        expect(isEntityRoute('/clinic/tokyo/nakano/a-one--f1')).to.equal(true)
        expect(isEntityRoute('/doctor')).to.equal(true)
        expect(isEntityRoute('/doctor/aiko-tanaka--p1')).to.equal(true)
        expect(isEntityRoute('/tokyo')).to.equal(true)
        expect(isEntityRoute('/tokyo/shibuya')).to.equal(true)
        expect(isEntityRoute('/tokyo/dentistry')).to.equal(true)
        expect(isEntityRoute('/tokyo/english-speaking')).to.equal(true)
        expect(isEntityRoute('/search')).to.equal(false)
        expect(isEntityRoute('/about')).to.equal(false)
        expect(isEntityRoute('/ja-JP/clinic/tokyo/nakano/a-one--f1')).to.equal(true)
        expect(isEntityRoute('/ja-JP/tokyo/dentistry')).to.equal(true)
        expect(isEntityRoute('/ja-JP/about')).to.equal(false)
        expect(isEntityRoute('/ja-JP')).to.equal(false)
    })
})

describe('isUntitledRoute', () => {
    it('treats authenticated and Auth0 surfaces as untitled, including nested paths', () => {
        expect(isUntitledRoute('/my-page')).to.equal(true)
        expect(isUntitledRoute('/my-page/edit-facility/1')).to.equal(true)
        expect(isUntitledRoute('/u/someone/')).to.equal(true)
        expect(isUntitledRoute('/login')).to.equal(true)
        expect(isUntitledRoute('/404')).to.equal(true)
        expect(isUntitledRoute('/about')).to.equal(false)
    })
})

describe('pageMetaI18nKey', () => {
    it('builds a pageMeta message path', () => {
        expect(pageMetaI18nKey('aboutTitle')).to.equal('pageMeta.aboutTitle')
    })
})
