import type { FacetIntroStats } from './facetIntro'
import type { FaqEntry } from './structuredData'

type Translate = (key: string, values: Record<string, unknown>) => string

/**
 * The questions a facet page answers from its own clinics (#371). A question is asked only when
 * at least one clinic has an answer on record, and every answer counts the unknowns as unknown:
 * an empty payment list or hours list is not "no" (#20, #294), and unknown insurance is not
 * self-pay (#18).
 */
export function facetFaqEntries(
    stats: FacetIntroStats,
    t: Translate,
    /** The other languages, already listed in the reader's language ("French and Korean"). */
    otherLanguages: string
): FaqEntry[] {
    const entries: FaqEntry[] = []
    const clinics = stats.clinicCount
    const insuranceKnown = stats.insuranceAcceptedCount + stats.insuranceNotAcceptedCount

    if (insuranceKnown > 0) {
        entries.push({
            question: t('hubPage.faqInsuranceQuestion', {}),
            answer: t('hubPage.faqInsuranceAnswer', {
                accepted: stats.insuranceAcceptedCount,
                selfPay: stats.insuranceNotAcceptedCount,
                unknown: clinics - insuranceKnown
            })
        })
    }

    if (otherLanguages) {
        entries.push({
            question: t('hubPage.faqLanguagesQuestion', {}),
            answer: t('hubPage.faqLanguagesAnswer', { languages: otherLanguages })
        })
    }

    if (stats.paymentKnownCount > 0) {
        entries.push({
            question: t('hubPage.faqCardQuestion', {}),
            answer: t('hubPage.faqCardAnswer', {
                card: stats.creditCardCount,
                noCard: stats.paymentKnownCount - stats.creditCardCount,
                unknown: clinics - stats.paymentKnownCount
            })
        })
    }

    if (stats.hoursKnownCount > 0) {
        entries.push({
            question: t('hubPage.faqWeekendQuestion', {}),
            answer: t('hubPage.faqWeekendAnswer', {
                weekend: stats.weekendCount,
                weekday: stats.hoursKnownCount - stats.weekendCount,
                unknown: clinics - stats.hoursKnownCount
            })
        })
    }

    return entries
}
