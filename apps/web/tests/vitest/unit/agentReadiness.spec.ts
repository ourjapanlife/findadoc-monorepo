import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect } from 'chai'
import {
    canNegotiateMarkdown,
    markdownPathFor,
    prefersMarkdown,
    withAcceptVary
} from '@/utils/markdownNegotiation'
import { guideBodyFor, guideMarkdownPath, guidePath, publishedGuides } from '@/utils/guides'
import { MCP_OPENAPI_URL, MCP_SERVER_URL, NPO_BALANCE_SHEET_URL, SITE_LOGO, SITE_ORIGIN } from '@findadoc/web-base/utils/site'

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '../../..')

function readPublic(filename: string): string {
    return readFileSync(join(rootDir, 'public', filename), 'utf8')
}

describe('agent discovery files', () => {
    it('publishes an llms.txt guide that names the directory, the API, and the MCP server', () => {
        const guide = readPublic('llms.txt')

        expect(guide).to.include('# Find a Doc, Japan')
        expect(guide).to.include(`${SITE_ORIGIN}/contact.md`)
        expect(guide).to.include(`${SITE_ORIGIN}/insurance.md`)
        expect(guide).to.include(`${SITE_ORIGIN}/sitemap.xml`)
        expect(guide).to.include(MCP_SERVER_URL)
        expect(guide).to.include(`${SITE_ORIGIN}/openapi.json`)
        expect(guide.length).to.be.at.least(500)
    })

    it('says which listed site pages have no markdown twin', () => {
        const start = readPublic('llms.txt').split('## Start here')[1]?.split('\n## ')[0] ?? ''
        const entries = start.split('\n').filter(line => line.startsWith('- ['))
        expect(entries.length).to.be.greaterThan(0)
        for (const line of entries) {
            const url = /\]\(([^)]+)\)/.exec(line)?.[1] ?? ''
            const twin = /\.(?:md|xml)$/.test(url)
            expect(twin || line.includes('no markdown twin'), line).to.equal(true)
        }
    })

    it('publishes MCP discovery and a GraphQL description', () => {
        const manifest = JSON.parse(readPublic('.well-known/mcp.json')) as { endpoint: string }
        const card = JSON.parse(readPublic('.well-known/mcp/server-card.json')) as {
            transport: { url: string }
            serverInfo: { icons: Array<{ src: string }> }
        }
        const graphql = JSON.parse(readPublic('graphql.json')) as { endpoint: string, protocol: string }
        const openapi = JSON.parse(readPublic('openapi.json')) as {
            openapi: string
            servers: Array<{ url: string }>
            paths: Record<string, { servers?: Array<{ url: string }> }>
        }

        expect(manifest.endpoint).to.equal(MCP_SERVER_URL)
        expect(card.transport.url).to.equal(MCP_SERVER_URL)
        expect(card.serverInfo.icons.map(icon => icon.src)).to.deep.equal([SITE_LOGO, `${SITE_ORIGIN}/favicon.svg`])
        expect(readPublic('llms.txt')).to.include(SITE_LOGO)
        expect(graphql).to.deep.include({ protocol: 'graphql', endpoint: 'https://api.findadoc.jp' })
        expect(openapi.openapi).to.equal('3.0.3')
        expect(openapi.paths).to.have.property('/llms.txt')
        // Top-level servers apply to every path, and the website paths answer only on www.
        expect(openapi.servers.map(server => server.url)).to.deep.equal([SITE_ORIGIN])
        expect(openapi.paths['/']?.servers?.[0]?.url).to.equal(graphql.endpoint)
        expect(openapi.paths['/mcp']?.servers?.[0]?.url).to.equal(new URL(MCP_SERVER_URL).origin)
        expect(readPublic('llms.txt')).to.include(MCP_OPENAPI_URL)
    })

    it('keeps trust-anchor copy long enough for a reader who does not run JavaScript', () => {
        const en = JSON.parse(readFileSync(join(rootDir, 'i18n/locales/en.json'), 'utf8')) as {
            about: { storyParagraph1: string, storyParagraph2: string }
            privacyPage: Record<string, unknown>
            contactPage: Record<string, string>
        }
        const about = `${en.about.storyParagraph1} ${en.about.storyParagraph2}`
        // The policy is nested by section; collect every string in it.
        const strings = (value: unknown): string[] => typeof value === 'string'
            ? [value]
            : Object.values(value as Record<string, unknown>).flatMap(strings)
        const privacy = strings(en.privacyPage).join(' ')
        const contact = [
            en.contactPage.intro,
            en.contactPage.whatBody,
            en.contactPage.npoBody,
            en.contactPage.addressNote
        ].join(' ')

        expect(about.length).to.be.at.least(500)
        expect(privacy.length).to.be.at.least(500)
        expect(contact.length).to.be.at.least(500)
        expect(readPublic('404.md')).to.include(`${SITE_ORIGIN}/sitemap.xml`)
        expect(readPublic('404.md')).to.include(`${SITE_ORIGIN}/llms.txt`)
    })
})

describe('prefersMarkdown', () => {
    it('accepts a markdown request and leaves browsers on HTML', () => {
        expect(prefersMarkdown('text/markdown')).to.equal(true)
        expect(prefersMarkdown('text/markdown, text/html;q=0.9')).to.equal(true)
        expect(prefersMarkdown('text/html')).to.equal(false)
        expect(prefersMarkdown('text/html, text/markdown;q=0.8')).to.equal(false)
        expect(prefersMarkdown('*/*')).to.equal(false)
        expect(prefersMarkdown(null)).to.equal(false)
    })

    it('maps the trust pages onto sibling markdown files', () => {
        expect(markdownPathFor('/about')).to.equal('/about.md')
        expect(markdownPathFor('/')).to.equal('/index.md')
        expect(markdownPathFor('/insurance')).to.equal('/insurance.md')
        expect(markdownPathFor('/ja-JP/about')).to.equal(undefined)
        expect(canNegotiateMarkdown('/about')).to.equal(true)
        expect(canNegotiateMarkdown('/about.md')).to.equal(false)
        expect(canNegotiateMarkdown('/findadoc-social.jpg')).to.equal(false)
        expect(withAcceptVary('Accept-Encoding')).to.equal('Accept-Encoding, Accept')
        expect(withAcceptVary('accept')).to.equal('accept')
    })
})

describe('privacy policy markdown twin', () => {
    it('names the effective date the page shows', () => {
        const en = JSON.parse(readFileSync(join(rootDir, 'i18n/locales/en.json'), 'utf8')) as {
            privacyPage: { date: string }
        }
        const effectiveDate = en.privacyPage.date.replace(/^Effective date:\s*/, '')

        expect(readPublic('privacypolicy.md')).to.include(`Effective date published there: ${effectiveDate}.`)
    })
})

describe('npo markdown twin', () => {
    it('links the balance sheet the page links', () => {
        expect(readPublic('npo.md')).to.include(NPO_BALANCE_SHEET_URL)
    })

    it('links the balance sheet without a sharing account id', () => {
        expect(new URL(NPO_BALANCE_SHEET_URL).searchParams.has('ouid')).to.equal(false)
    })
})

describe('about markdown twin', () => {
    it('does not say every listing was checked by moderators', () => {
        const about = readPublic('about.md')

        expect(about).not.to.include('suggested by the public and checked by moderators')
        expect(about).to.include('unverified')
    })
})

describe('terms markdown twin', () => {
    it('carries every numbered section heading of the terms page', () => {
        const en = JSON.parse(readFileSync(join(rootDir, 'i18n/locales/en.json'), 'utf8')) as {
            termsPage: { heading: string, sections: Record<string, { heading: string }> }
        }
        const markdown = readPublic('terms.md')

        expect(markdown).to.include(`# ${en.termsPage.heading}`)
        for (const [key, section] of Object.entries(en.termsPage.sections)) {
            expect(markdown, `termsPage.sections.${key}`).to.include(`## ${section.heading}`)
        }
    })

    it('is listed in llms.txt and offered for /terms', () => {
        expect(readPublic('llms.txt')).to.include(`${SITE_ORIGIN}/terms.md`)
        expect(markdownPathFor('/terms')).to.equal('/terms.md')
    })
})

describe('insurance markdown twin', () => {
    it('carries every English paragraph of the insurance page', () => {
        const en = JSON.parse(readFileSync(join(rootDir, 'i18n/locales/en.json'), 'utf8')) as {
            insurancePage: Record<string, string>
        }
        const markdown = readPublic('insurance.md')

        for (const [key, value] of Object.entries(en.insurancePage)) {
            expect(markdown, `insurancePage.${key}`).to.include(value)
        }
    })
})

describe('guide markdown twins (#373)', () => {
    it('serves, lists and matches every published guide', () => {
        const guide = readPublic('llms.txt')
        for (const entry of publishedGuides()) {
            const twinPath = guideMarkdownPath(entry.slug)
            const markdown = readPublic(twinPath.slice(1))
            const english = guideBodyFor(entry, 'en-US')
            const paragraphs = english.sections.flatMap(section => [
                section.heading,
                ...section.paragraphs,
                ...(section.items ?? [])
            ])

            expect(markdownPathFor(guidePath(entry.slug))).to.equal(twinPath)
            expect(guide, entry.slug).to.include(`${SITE_ORIGIN}${twinPath}`)
            for (const text of [english.title, ...paragraphs]) {
                expect(markdown, `${entry.slug}: ${text}`).to.include(text)
            }
        }
    })
})
