import { expect } from 'chai'
import {
    acceptedTranslations,
    glossaryFor,
    keysToTranslate,
    mergeInEnglishOrder
} from '../../../i18n/translationPlan.js'
import glossary from '../../../i18n/healthGlossary.json'

const english = {
    hubPage: {
        heading: 'Healthcare in {prefecture}',
        count: 'No clinics | 1 clinic | {n} clinics',
        brand: 'Find a Doc'
    },
    footer: { insurance: 'Health insurance' }
}

describe('keysToTranslate (#372)', () => {
    it('offers missing keys and English leftovers, never a reviewed translation', () => {
        const target = {
            hubPage: { heading: '{prefecture}の医療', count: 'No clinics | 1 clinic | {n} clinics', brand: 'Find a Doc' }
        }

        expect(keysToTranslate(english, target, new Set(['hubPage.brand']))).to.deep.equal([
            'hubPage.count',
            'footer.insurance'
        ])
    })
})

describe('acceptedTranslations', () => {
    it('keeps only text with the English placeholders and plural forms', () => {
        const source = {
            'hubPage.heading': 'Healthcare in {prefecture}',
            'hubPage.count': 'No clinics | 1 clinic | {n} clinics',
            'footer.insurance': 'Health insurance'
        }
        const { accepted, rejected } = acceptedTranslations(source, [
            { key: 'hubPage.heading', text: '{prefecture}の医療' },
            { key: 'hubPage.count', text: '{n}件のクリニック' },
            { key: 'footer.insurance', text: 'Health insurance' },
            { key: 'not.asked', text: '余計' }
        ])

        expect(accepted).to.deep.equal({ 'hubPage.heading': '{prefecture}の医療' })
        expect(rejected).to.deep.equal(['hubPage.count', 'footer.insurance', 'not.asked'])
    })
})

describe('mergeInEnglishOrder', () => {
    it('adds the new keys where en.json has them and keeps the reviewed ones', () => {
        const merged = mergeInEnglishOrder(english, { footer: { insurance: '健康保険' } }, {
            'hubPage.heading': '{prefecture}の医療'
        })

        expect(JSON.stringify(merged)).to.equal(JSON.stringify({
            hubPage: { heading: '{prefecture}の医療' },
            footer: { insurance: '健康保険' }
        }))
    })
})

describe('glossaryFor', () => {
    it('sends only the health terms the text uses', () => {
        const terms = glossaryFor(glossary, ['Bring your health insurance card and call #7119 at night.'])

        expect(terms.map(term => term.ja)).to.deep.equal(['保険証', '救急安心センター'])
    })
})
