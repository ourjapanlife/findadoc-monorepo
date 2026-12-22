<template>
    <section
        class="flex max-w-3xl flex-col gap-2 text-sm/relaxed text-primary-text"
        data-testid="hub-facet-intro"
    >
        <p
            v-for="(paragraph, index) in paragraphs"
            :key="index"
            class="m-0"
        >
            {{ paragraph }}
        </p>
    </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { FacetPage } from '~/utils/facetIndex'
import { facetIntroStats } from '~/utils/facetIntro'
import { hubPlaceName } from '@findadoc/web-base/utils/hubLabels'
import { languageName } from '@findadoc/web-base/utils/languageName'

const props = defineProps<{
    facet: FacetPage
    /** The facet in the reader's language ("Dentistry", "英語"). */
    facetLabel: string
    /** The prefecture in the reader's language. */
    prefecture: string
}>()

const { t, locale } = useI18n()

const stats = computed(() => facetIntroStats(props.facet))

/** Japanese and Chinese sentences run on without a space. */
const sentenceGap = computed(() => (/^(ja|zh)/.test(locale.value) ? '' : ' '))

function listText(items: readonly string[]): string {
    return new Intl.ListFormat(locale.value, { style: 'long', type: 'conjunction' }).format(items)
}

const leadSentence = computed(() => {
    const shared = {
        professionals: t('hubPage.professionalCount', stats.value.professionalCount),
        clinics: t('hubPage.facilityCount', stats.value.clinicCount),
        prefecture: props.prefecture
    }
    if (props.facet.kind === 'specialty') {
        return t('hubPage.introSpecialty', { ...shared, specialty: props.facetLabel })
    }
    if (props.facet.kind === 'language') {
        return t('hubPage.introLanguage', { ...shared, language: props.facetLabel })
    }
    if (props.facet.kind === 'languageSpecialty') {
        return t('hubPage.introLanguageSpecialty', {
            ...shared,
            specialty: props.facetLabel,
            language: props.facet.locale ? languageName(props.facet.locale, locale.value) : ''
        })
    }
    return t('hubPage.introGender', shared)
})

const placeSentence = computed(() => {
    const names = stats.value.cities.map(city => hubPlaceName(city.cityEn, city.cityJa, locale.value))
    const [only] = names
    if (stats.value.cityCount === 1) {
        // "All of them" only when every clinic here has that city on record.
        const everyClinic = stats.value.cities[0]?.clinicCount === stats.value.clinicCount
        return only && everyClinic ? t('hubPage.introOneCity', { city: only }) : ''
    }
    if (names.length === 0) {
        return ''
    }
    return t('hubPage.introCities', { cities: listText(names), count: stats.value.cityCount })
})

const factSentences = computed(() => {
    const facts = stats.value
    const sentences: string[] = []
    if (facts.otherLanguages.length > 0) {
        const names = facts.otherLanguages.map(code => languageName(code, locale.value))
        sentences.push(t('hubPage.introLanguages', { languages: listText(names) }))
    }
    // Counts only answers on record; an unknown says nothing.
    if (facts.insuranceAcceptedCount > 0) {
        sentences.push(t('hubPage.introInsurance', { n: facts.insuranceAcceptedCount }, facts.insuranceAcceptedCount))
    }
    if (facts.femaleCount !== undefined && facts.femaleCount > 0) {
        sentences.push(t('hubPage.introFemale', { n: facts.femaleCount }, facts.femaleCount))
    }
    if (facts.weekendCount > 0) {
        sentences.push(t('hubPage.introWeekend', { n: facts.weekendCount }, facts.weekendCount))
    }
    return sentences
})

const paragraphs = computed(() => [
    [leadSentence.value, placeSentence.value].filter(Boolean).join(sentenceGap.value),
    factSentences.value.join(sentenceGap.value),
    t('hubPage.introClosing')
].filter(Boolean))
</script>
