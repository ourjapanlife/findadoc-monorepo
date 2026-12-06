import { expect } from 'chai'
import { facetFaqEntries } from '@/utils/facetFaq'
import type { FacetIntroStats } from '@/utils/facetIntro'
import { faqPageJsonLd, serializeJsonLd } from '@/utils/structuredData'

function stats(overrides: Partial<FacetIntroStats> = {}): FacetIntroStats {
    return {
        clinicCount: 10,
        professionalCount: 12,
        cityCount: 3,
        cities: [],
        otherLanguages: [],
        insuranceAcceptedCount: 0,
        insuranceNotAcceptedCount: 0,
        paymentKnownCount: 0,
        creditCardCount: 0,
        hoursKnownCount: 0,
        weekendCount: 0,
        ...overrides
    }
}

// Echoes the key and its values, so a test reads what the page would say.
function t(key: string, values: Record<string, unknown>): string {
    const parts = Object.entries(values).map(([name, value]) => `${name}=${String(value)}`)
    return parts.length ? `${key}(${parts.join(',')})` : key
}

describe('facetFaqEntries (#371)', () => {
    it('asks nothing when no clinic has an answer on record', () => {
        expect(facetFaqEntries(stats(), t, '')).to.deep.equal([])
    })

    it('counts unknown clinics as unknown, not as no', () => {
        const entries = facetFaqEntries(stats({
            insuranceAcceptedCount: 4,
            insuranceNotAcceptedCount: 1,
            paymentKnownCount: 6,
            creditCardCount: 5,
            hoursKnownCount: 7,
            weekendCount: 2
        }), t, '')

        expect(entries.map(entry => entry.answer)).to.deep.equal([
            'hubPage.faqInsuranceAnswer(accepted=4,selfPay=1,unknown=5)',
            'hubPage.faqCardAnswer(card=5,noCard=1,unknown=4)',
            'hubPage.faqWeekendAnswer(weekend=2,weekday=5,unknown=3)'
        ])
    })

    it('answers the languages question only when other languages are listed', () => {
        const entries = facetFaqEntries(stats(), t, 'French and Korean')

        expect(entries).to.deep.equal([{
            question: 'hubPage.faqLanguagesQuestion',
            answer: 'hubPage.faqLanguagesAnswer(languages=French and Korean)'
        }])
    })
})

describe('faqPageJsonLd', () => {
    it('builds an FAQPage whose text cannot close the script tag', () => {
        const node = faqPageJsonLd([{ question: 'Open on weekends?', answer: 'Yes </script>' }])

        expect(node['@type']).to.equal('FAQPage')
        expect(node.mainEntity).to.deep.equal([{
            '@type': 'Question',
            name: 'Open on weekends?',
            acceptedAnswer: { '@type': 'Answer', text: 'Yes </script>' }
        }])
        expect(serializeJsonLd(node)).to.not.include('</script>')
    })
})
