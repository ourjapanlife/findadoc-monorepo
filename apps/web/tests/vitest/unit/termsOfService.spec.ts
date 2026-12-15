/// <reference types="vitest/globals" />
import { expect } from 'chai'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { localizedPath } from '@findadoc/web-base/utils/localePath'
import { pageDescriptionKeyForPath } from '@/utils/pageTitles'
import { TERMS_SECTIONS, termsBlocks, termsSectionKeys } from '@/utils/termsOfService'

const localesDir = join(__dirname, '../../../i18n/locales')
const localeFiles = readdirSync(localesDir).filter(name => name.endsWith('.json'))

type Messages = Record<string, unknown>

function termsPage(file: string): Messages {
    return (JSON.parse(readFileSync(join(localesDir, file), 'utf8')) as { termsPage: Messages }).termsPage
}

function messageAt(messages: Messages, keypath: string): unknown {
    return keypath.split('.').reduce<unknown>(
        (node, key) => (node !== null && typeof node === 'object' ? (node as Messages)[key] : undefined),
        { termsPage: messages }
    )
}

describe('terms of service sections', () => {
    for (const file of localeFiles) {
        it(`${file} has exactly the headings and paragraphs the page renders, in order`, () => {
            const sections = termsPage(file).sections as Record<string, Messages>
            expect(Object.keys(sections)).to.deep.equal(TERMS_SECTIONS.map(section => section.id))
            for (const section of TERMS_SECTIONS) {
                expect(Object.keys(sections[section.id] ?? {}), `${file} ${section.id}`)
                    .to.deep.equal(termsSectionKeys(section))
            }
            for (const block of termsBlocks()) {
                expect(messageAt(termsPage(file), block.keypath), `${file} ${block.keypath}`)
                    .to.be.a('string').and.not.equal('')
            }
        })

        it(`${file} only uses the placeholders the page fills`, () => {
            const page = termsPage(file)
            const placeholders = termsBlocks()
                .flatMap(block => String(messageAt(page, block.keypath)).match(/\{[^}]*\}/g) ?? [])
            expect(placeholders.sort()).to.deep.equal(['{email}', '{privacyLink}'])
            expect(page.privacyLink).to.be.a('string').and.not.equal('')
        })
    }

    it('describes the page with its translated subheading in every locale', () => {
        expect(pageDescriptionKeyForPath('/terms')).to.equal('termsPage.subheading')
        expect(pageDescriptionKeyForPath(localizedPath('/terms', 'de-DE'))).to.equal('termsPage.subheading')
    })
})
