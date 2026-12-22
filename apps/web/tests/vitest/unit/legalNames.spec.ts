import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect } from 'chai'
import { NPO_LEGAL_NAME, NPO_REGISTRATION_NUMBER } from '@findadoc/web-base/utils/site'

const localesDir = join(dirname(fileURLToPath(import.meta.url)), '../../../i18n/locales')
const localeFiles = readdirSync(localesDir).filter(name => name.endsWith('.json'))

type LegalMessages = {
    npoPage: { numberLabel: string }
    contactPage: { npoBody: string }
    footer: { copyright: string }
    legalPages: { japaneseGoverns: string }
}

function messages(fileName: string): LegalMessages {
    return JSON.parse(readFileSync(join(localesDir, fileName), 'utf8')) as LegalMessages
}

describe('legal names in every locale', () => {
    it('keeps the registered NPO name exactly as registered', () => {
        for (const fileName of localeFiles) {
            const locale = messages(fileName)
            expect(locale.footer.copyright, fileName).to.include(NPO_LEGAL_NAME)
            expect(locale.contactPage.npoBody, fileName).to.include(NPO_LEGAL_NAME)
        }
    })

    it('calls the number the corporate number, with its Japanese name', () => {
        for (const fileName of localeFiles) {
            const locale = messages(fileName)
            expect(locale.npoPage.numberLabel, fileName).to.include('法人番号')
            expect(locale.contactPage.npoBody, fileName).to.include('法人番号')
            expect(locale.contactPage.npoBody, fileName).to.include(NPO_REGISTRATION_NUMBER)
        }
    })
})

describe('governing language of the legal pages', () => {
    const webDir = join(localesDir, '../..')

    it('shows the Japanese-governs line on the terms and privacy pages', () => {
        for (const page of ['terms.vue', 'privacypolicy.vue']) {
            expect(readFileSync(join(webDir, 'pages', page), 'utf8'), page).to.include('legalPages.japaneseGoverns')
        }
    })

    it('says so in the plain-text twins', () => {
        expect(readFileSync(join(webDir, 'public/terms.md'), 'utf8')).to.include('https://www.findadoc.jp/ja-JP/terms, governs')
        expect(readFileSync(join(webDir, 'public/privacypolicy.md'), 'utf8'))
            .to.include('https://www.findadoc.jp/ja-JP/privacypolicy, governs')
    })
})
