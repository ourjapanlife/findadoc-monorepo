import { expect } from 'chai'
import {
    findPublishedGuide,
    guideBodyFor,
    guideMarkdownPath,
    isGuidePath,
    isPublishedGuide,
    publishedGuides,
    type Guide,
    type GuideBody
} from '@/utils/guides'
import { directoryLocaleCodesForPath } from '@/utils/directoryLocales'
import { HUB_PRERENDER_LOCALE_CODES } from '@findadoc/web-base/utils/localePath'
import { guideSitemapUrls } from '@/utils/sitemap'
import { isEntityRoute } from '@/utils/pageTitles'
import { medicalWebPageJsonLd } from '@/utils/structuredData'

function body(title: string): GuideBody {
    return {
        title,
        description: `${title} description`,
        sections: [{ heading: 'Before you go', paragraphs: ['Bring your health insurance card.'] }],
        sources: [{ label: 'Ministry of Health', url: 'https://www.mhlw.go.jp/' }],
        related: [{ label: 'Psychiatry in Tokyo', path: '/tokyo/psychiatry' }]
    }
}

const review = { reviewer: 'Test Reviewer', reviewerRole: 'Pharmacist', lastReviewed: '2026-11-01' }
const everyLocale = Object.fromEntries(HUB_PRERENDER_LOCALE_CODES.map(code => [code, body(`Guide ${code}`)]))

const published: Guide = {
    slug: 'seeing-a-doctor',
    review,
    bodies: { ...everyLocale, 'en-US': body('Seeing a doctor') }
}
const unreviewed: Guide = { slug: 'draft', bodies: published.bodies }
const englishOnly: Guide = { slug: 'english-only', review, bodies: { 'en-US': body('English only') } }

describe('guides (#373)', () => {
    it('publishes only a reviewed guide written in every hub locale', () => {
        expect(isPublishedGuide(published)).to.equal(true)
        expect(isPublishedGuide(unreviewed)).to.equal(false)
        expect(isPublishedGuide(englishOnly)).to.equal(false)
        expect(publishedGuides([published, unreviewed, englishOnly]).map(guide => guide.slug))
            .to.deep.equal(['seeing-a-doctor'])
        expect(findPublishedGuide('draft', [published, unreviewed])).to.equal(undefined)
    })

    it('reads the page language, and English outside the hub locales', () => {
        expect(guideBodyFor(published, 'ja-JP').title).to.equal('Guide ja-JP')
        expect(guideBodyFor(published, 'de-DE').title).to.equal('Seeing a doctor')
    })

    it('is generated, indexed and listed in the hub locales', () => {
        expect(isGuidePath('/ja-JP/guides/seeing-a-doctor')).to.equal(true)
        expect(isEntityRoute('/guides/seeing-a-doctor')).to.equal(true)
        expect(directoryLocaleCodesForPath('/guides/seeing-a-doctor')).to.deep.equal(HUB_PRERENDER_LOCALE_CODES)
        expect(guideMarkdownPath('seeing-a-doctor')).to.equal('/guides/seeing-a-doctor.md')

        const urls = guideSitemapUrls([published])
        expect(urls.map(url => url.loc)).to.deep.equal([
            '/guides/seeing-a-doctor',
            '/ja-JP/guides/seeing-a-doctor',
            '/zh-CN/guides/seeing-a-doctor',
            '/vi-VN/guides/seeing-a-doctor',
            '/ko-KR/guides/seeing-a-doctor'
        ])
        expect(urls[0]?.lastmod).to.equal('2026-11-01')
    })

    it('names the reviewer and the review date in MedicalWebPage JSON-LD', () => {
        const node = medicalWebPageJsonLd({
            title: 'Seeing a doctor',
            description: 'How it works',
            path: '/guides/seeing-a-doctor',
            localeCode: 'ja-JP',
            ...review
        })

        expect(node['@type']).to.equal('MedicalWebPage')
        expect(node.url).to.equal('https://www.findadoc.jp/ja-JP/guides/seeing-a-doctor')
        expect(node.lastReviewed).to.equal('2026-11-01')
        expect(node.reviewedBy).to.deep.equal({ '@type': 'Person', name: 'Test Reviewer', jobTitle: 'Pharmacist' })
    })
})
