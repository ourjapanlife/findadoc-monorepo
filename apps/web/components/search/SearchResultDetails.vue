<template>
    <div
        data-testid="search-result-details"
        class="flex flex-col gap-8"
    >
        <header class="flex flex-col gap-3">
            <div class="flex flex-col gap-1">
                <component
                    :is="heading"
                    id="search-details-title"
                    class="text-2xl/tight font-bold wrap-anywhere text-primary-text"
                >
                    {{ facilityName }}
                </component>
                <p
                    v-if="otherLanguageName"
                    class="m-0 text-lg wrap-anywhere text-primary-text-muted"
                    data-testid="clinic-other-name"
                    :lang="isJapanese ? 'en' : 'ja'"
                >
                    {{ otherLanguageName }}
                </p>
                <p class="m-0 wrap-anywhere text-primary-text-muted">
                    {{ addressLine1 }}
                    <template v-if="addressLine2">
                        <br>{{ addressLine2 }}
                    </template>
                </p>
            </div>

            <div class="mt-1 flex flex-wrap gap-2">
                <a
                    v-if="phoneHref"
                    :href="`tel:${phoneHref}`"
                    data-testid="search-details-call"
                    class="btn btn-primary btn-sm"
                    @click="trackContact('Call clicked')"
                >
                    <SVGPhoneIcon
                        class="size-4 stroke-current"
                        aria-hidden="true"
                    />
                    {{ t('searchResultsDetails.callNow') }}
                </a>
                <a
                    v-if="website"
                    :href="website"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="btn btn-secondary btn-sm"
                    @click="trackContact('Website clicked')"
                >
                    <SVGGlobeIcon
                        class="size-4 stroke-current"
                        aria-hidden="true"
                    />
                    {{ t('search.website') }}<span class="sr-only">{{ ` ${t('common.opensInNewTab')}` }}</span>
                </a>
                <OpenMapsButton
                    v-if="mapsUrl"
                    :href="mapsUrl"
                    @click="trackContact('Maps clicked')"
                />
                <a
                    v-if="email"
                    :href="`mailto:${email}`"
                    class="btn btn-secondary btn-sm"
                    @click="trackContact('Email clicked')"
                >
                    <SVGEmailIcon
                        class="size-4 stroke-current"
                        aria-hidden="true"
                    />
                    {{ t('search.email') }}
                </a>
            </div>

            <dl
                v-if="phone || website || payment || facilityLanguages"
                class="m-0 flex flex-col gap-1 text-sm text-primary-text-muted"
            >
                <div
                    v-if="phone"
                    class="flex gap-2"
                >
                    <dt class="font-semibold">
                        {{ t('search.phone') }}
                    </dt>
                    <dd class="m-0 select-all">
                        {{ phone }}
                    </dd>
                </div>
                <div
                    v-if="website"
                    class="flex min-w-0 gap-2"
                >
                    <dt class="shrink-0 font-semibold">
                        {{ t('search.website') }}
                    </dt>
                    <dd class="m-0 min-w-0 truncate">
                        {{ websiteLabel }}
                    </dd>
                </div>
                <div
                    v-if="facilityLanguages"
                    class="flex gap-2"
                    data-testid="facility-languages"
                >
                    <dt class="shrink-0 font-semibold">
                        {{ t('search.languagesSpoken') }}
                    </dt>
                    <dd class="m-0 flex flex-col gap-0.5">
                        <span>{{ facilityLanguages }}</span>
                        <!-- Clinic-level languages are not a promise about any one doctor. -->
                        <span
                            class="text-xs"
                            data-testid="facility-languages-caveat"
                        >
                            {{ t('search.clinicLanguagesCaveat') }}
                        </span>
                    </dd>
                </div>
                <div
                    v-if="payment"
                    class="flex gap-2"
                    data-testid="facility-payment-options"
                >
                    <dt class="shrink-0 font-semibold">
                        {{ t('search.payment') }}
                    </dt>
                    <dd class="m-0">
                        {{ payment }}
                    </dd>
                </div>
            </dl>
            <OpeningToday :hours="facility.openingHours" />
            <JapaneseInsuranceNote :value="facility.japaneseInsurance" />
        </header>

        <!-- Hours and the note show only when a moderator has filled them (#294). -->
        <section
            v-if="hoursRows.length"
            class="flex flex-col gap-2"
            data-testid="facility-opening-hours"
            aria-labelledby="facility-opening-hours-title"
        >
            <component
                :is="sectionHeading"
                id="facility-opening-hours-title"
                class="text-sm font-semibold tracking-wide text-primary-text-muted uppercase"
            >
                {{ t('openingHours.title') }}
            </component>
            <dl class="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                <template
                    v-for="row in hoursRows"
                    :key="row.day"
                >
                    <dt class="flex items-center gap-2 font-semibold text-primary-text">
                        {{ row.label }}
                        <span
                            v-if="row.day === todayRow"
                            class="chip h-5 px-2 text-xs"
                            data-testid="facility-opening-hours-today"
                        >{{ t('openingHours.todayMarker') }}</span>
                    </dt>
                    <dd
                        class="m-0"
                        :class="hoursRowClass(row)"
                    >
                        <template v-if="row.closed">
                            {{ row.times }}
                        </template>
                        <template
                            v-for="(range, rangeIndex) in row.ranges"
                            v-else
                            :key="range"
                        >
                            <span class="whitespace-nowrap">{{ range }}</span>{{ rangeIndex < row.ranges.length - 1 ? ', ' : '' }}
                        </template>
                    </dd>
                </template>
            </dl>
            <p class="m-0 text-xs text-primary-text-muted">
                {{ t('openingHours.disclaimer') }}
            </p>
        </section>

        <section
            v-if="note"
            class="flex flex-col gap-2"
            data-testid="facility-additional-info"
            aria-labelledby="facility-additional-info-title"
        >
            <component
                :is="sectionHeading"
                id="facility-additional-info-title"
                class="text-sm font-semibold tracking-wide text-primary-text-muted uppercase"
            >
                {{ t('facilityAdditionalInfo.title') }}
            </component>
            <p
                class="m-0 text-sm wrap-anywhere whitespace-pre-line text-primary-text"
                :lang="note.lang"
            >
                {{ note.text }}
            </p>
        </section>

        <section
            v-if="professionals.length || listsNoDoctors"
            class="flex flex-col gap-3"
        >
            <component
                :is="sectionHeading"
                class="text-sm font-semibold tracking-wide text-primary-text-muted uppercase"
            >
                {{ professionalsCountText }}
            </component>
            <!--
                The clinic page narrows its own list by type and gender, even with no search (#336).
                Nobody is hidden: matches move up and the rest are dimmed.
            -->
            <div
                v-if="showClinicDoctorFilters"
                data-testid="clinic-doctor-filters"
                class="grid grid-cols-1 gap-4 landscape:grid-cols-2"
            >
                <FilterSegments
                    v-if="clinicHasBothTypes"
                    v-model="clinicType"
                    :legend="t('search.typeLabel')"
                    :options="professionalTypeOptions(t)"
                    test-id="clinic-filter-type"
                />
                <FilterSegments
                    v-model="clinicGender"
                    :legend="t('search.genderLabel')"
                    :options="genderOptions(t)"
                    :hint="t('search.genderHint')"
                    test-id="clinic-filter-gender"
                />
            </div>
            <DoctorMatchMeter
                v-if="isFiltering"
                :text="matchCountText"
                :matching="matchingCount"
                :total="orderedProfessionals.length"
                test-id="search-details-match-count"
            />
            <!-- A clinic can be listed before anyone names a doctor there (#21). Say so rather than leave a bare heading. -->
            <div
                v-if="listsNoDoctors"
                data-testid="search-details-no-professionals"
                class="card flex flex-col gap-2 p-4"
            >
                <p class="m-0 text-primary-text">
                    {{ t('search.noProfessionalsNote') }}
                </p>
                <NuxtLink
                    :to="linkTo('/submit')"
                    data-testid="search-details-add-professional"
                    class="self-start font-medium text-primary hover:underline"
                >
                    {{ t('search.addProfessional') }}
                </NuxtLink>
            </div>
            <ul
                v-else
                class="m-0 flex list-none flex-col gap-3 p-0"
            >
                <li
                    v-for="(professional, index) in professionals"
                    :key="professional.id"
                    :ref="element => setProfessionalItem(element, index)"
                    data-testid="search-details-professional"
                    :data-matches="isFiltering ? String(professional.matches) : undefined"
                    class="card flex-col gap-3 p-4 transition-opacity"
                    :class="[
                        index < visibleProfessionalCount ? 'flex' : 'hidden',
                        isFiltering && !professional.matches
                            ? 'opacity-70 focus-within:opacity-100 hover:opacity-100'
                            : '',
                    ]"
                    tabindex="-1"
                >
                    <div class="flex flex-col">
                        <div class="flex items-start justify-between gap-3">
                            <NuxtLink
                                :to="linkTo(professional.path)"
                                class="min-w-0 text-lg/snug font-semibold wrap-anywhere text-primary hover:underline"
                                @click="track('Doctor opened', { from: surface })"
                            >
                                {{ professional.name }}
                            </NuxtLink>
                            <span
                                v-if="isFiltering && professional.matches"
                                data-testid="search-details-professional-matches"
                                class="chip chip-primary h-6 shrink-0 px-2.5 text-xs"
                            >
                                {{ t('search.matchesTag') }}
                            </span>
                        </div>
                        <p
                            v-if="professional.degrees"
                            class="m-0 text-sm text-primary-text-muted"
                        >
                            {{ professional.degrees }}
                        </p>
                    </div>
                    <p
                        v-if="professional.specialties"
                        class="m-0 text-primary-text"
                    >
                        {{ professional.specialties }}
                    </p>
                    <div
                        v-if="professional.languages.length"
                        class="flex flex-col gap-1.5"
                    >
                        <span class="text-xs font-semibold tracking-wide text-primary-text-muted uppercase">
                            {{ t('searchResultsDetails.speaks') }}
                        </span>
                        <ul class="m-0 flex list-none flex-wrap gap-1.5 p-0">
                            <li
                                v-for="languageName in professional.languages"
                                :key="languageName"
                                class="chip chip-primary h-7 px-2.5 text-xs"
                            >
                                {{ languageName }}
                            </li>
                        </ul>
                    </div>
                    <p
                        v-if="professional.additionalInfo"
                        lang="en"
                        class="m-0 text-sm wrap-anywhere whitespace-pre-line text-primary-text-muted"
                    >
                        {{ professional.additionalInfo }}
                    </p>
                    <p
                        v-if="professional.updated"
                        class="m-0 text-xs text-primary-text-muted"
                    >
                        {{ t('searchResultsDetails.lastUpdate') }}: {{ professional.updated }}
                    </p>
                </li>
            </ul>
            <!--
                A clinic can list dozens of doctors. Show a page at a time so the correction prompt
                below the list stays in reach. Every doctor stays in the HTML, so crawlers find each link.
            -->
            <div
                v-if="hiddenProfessionalCount"
                class="flex flex-wrap gap-2"
            >
                <button
                    type="button"
                    class="btn btn-secondary btn-sm"
                    data-testid="search-details-show-more-professionals"
                    @click="showMoreProfessionals"
                >
                    {{ showMoreText }}
                </button>
                <button
                    v-if="hiddenProfessionalCount > PROFESSIONALS_PAGE_SIZE"
                    type="button"
                    class="btn btn-ghost btn-sm"
                    data-testid="search-details-show-all-professionals"
                    @click="showAllProfessionals"
                >
                    {{ showAllText }}
                </button>
            </div>
        </section>

        <!--
            Imported facilities and their map pins come from Ministry of Health data, used under
            公共データ利用規約 (PDL1.0): name each source with its page, and say we edited it.
        -->
        <i18n-t
            v-if="fromMinistryData"
            keypath="searchResultsDetails.sourceCredit"
            tag="p"
            scope="global"
            class="m-0 text-xs text-primary-text-muted"
            data-testid="facility-source-credit"
        >
            <template #list>
                <a
                    :href="MHLW_INSTITUTION_LIST_URL"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="underline"
                >{{ t('searchResultsDetails.sourceInstitutionList') }}
                    <span class="sr-only">{{ ` ${t('common.opensInNewTab')}` }}</span></a>
            </template>
            <template #openData>
                <a
                    :href="MHLW_OPEN_DATA_URL"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="underline"
                >{{ t('searchResultsDetails.sourceOpenData') }}
                    <span class="sr-only">{{ ` ${t('common.opensInNewTab')}` }}</span></a>
            </template>
        </i18n-t>
        <!--
            Imported facilities the ministry has no pin for are placed by street address with GSI's
            address search (国土地理院コンテンツ利用規約): credit the source.
        -->
        <i18n-t
            v-if="fromMinistryData"
            keypath="searchResultsDetails.pinCredit"
            tag="p"
            scope="global"
            class="m-0 text-xs text-primary-text-muted"
            data-testid="facility-pin-credit"
        >
            <template #gsi>
                <a
                    :href="GSI_ADDRESS_SEARCH_URL"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="underline"
                >{{ t('searchResultsDetails.pinSourceGsi') }}
                    <span class="sr-only">{{ ` ${t('common.opensInNewTab')}` }}</span></a>
            </template>
        </i18n-t>
    </div>
</template>

<script setup lang="ts">
import { useLocaleLink } from '~/composables/useLocaleLink'
import { computed, nextTick, ref, watch, type ComponentPublicInstance } from 'vue'
import { useI18n } from 'vue-i18n'
import { FacilitySource } from '@findadoc/graphql'
import OpenMapsButton from '~/components/common/OpenMapsButton.vue'
import DoctorMatchMeter from '~/components/search/DoctorMatchMeter.vue'
import FilterSegments from '~/components/search/FilterSegments.vue'
import SVGGlobeIcon from '~/assets/icons/globe-icon.svg'
import SVGPhoneIcon from '~/assets/icons/phone-icon.svg'
import SVGEmailIcon from '~/assets/icons/email-icon.svg'
import { useSpecialtiesStore } from '~/stores/specialtiesStore'
import { formatHealthcareProfessionalName } from '~/utils/nameUtils'
import { isJapaneseLocale, toGqlLocale } from '~/utils/activeLocale'
import { formatToReadableDate } from '~/utils/dateUtils'
import { useUmami } from '~/composables/useUmamiTracking'
import { noteSearchDetailsContact, type EventProps } from '~/utils/analyticsEvents'
import { professionalPath } from '~/utils/doctorPath'
import { formatPaymentOptions } from '~/utils/paymentOptions'
import { spokenLanguageNames } from '~/utils/languageName'
import { joinListForLocale, listSeparator } from '~/utils/listJoin'
import { openingDayOn, openingHoursRows, visitorNote, type OpeningHoursRow } from '~/utils/openingHours'
import { useJapanToday } from '~/composables/useJapanToday'
import { facilityEmail,
    facilityMapsUrl,
    facilityPhone,
    facilityPhoneHref,
    facilityWebsiteLabel,
    facilityWebsiteUrl,
    hasProfessionalFilters,
    matchesProfessional,
    type FacilitySearchResult,
    type SearchFilters } from '~/utils/searchDirectory'
import { genderOptions, professionalTypeOptions } from '~/utils/searchMoreFilterLabels'
import {
    PROFESSIONAL_TYPE,
    isDoctorGender,
    isProfessionalType,
    professionalTypeOf,
    type DoctorGender,
    type ProfessionalType
} from '~/utils/searchMoreFilters'

const { linkTo } = useLocaleLink()

const props = withDefaults(defineProps<{
    facility: FacilitySearchResult
    heading?: 'h1' | 'h2'
    surface?: EventProps['Call clicked']['surface']
    /**
     * The search's filters, on /search. The panel lists every doctor here and puts the ones
     * that match first (#336). Without it, the clinic page offers its own type and gender.
     */
    filters?: SearchFilters
}>(), {
    heading: 'h2',
    surface: 'search_details'
})

/** Section headings sit one level under the clinic name. */
const sectionHeading = computed(() => (props.heading === 'h1' ? 'h2' : 'h3'))

const { t, locale } = useI18n()
const specialtiesStore = useSpecialtiesStore()

// The ministry pages the credit links to (#21).
const MHLW_INSTITUTION_LIST_URL = 'https://www.mhlw.go.jp/stf/newpage_05774.html'
const MHLW_OPEN_DATA_URL = 'https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/kenkou_iryou/iryou/newpage_43373.html'
const GSI_ADDRESS_SEARCH_URL = 'https://maps.gsi.go.jp/'

const fromMinistryData = computed(() => props.facility.source === FacilitySource.MhlwMultilingualInstitutions)
const { track } = useUmami()

// Keyed off vue-i18n, not localeStore: the store lags behind a cookie-driven locale.
const isJapanese = computed(() => isJapaneseLocale(locale.value))

const facilityName = computed(() => (isJapanese.value ? props.facility.nameJa : props.facility.nameEn) || props.facility.nameEn)

const otherLanguageName = computed(() => {
    const other = isJapanese.value ? props.facility.nameEn : props.facility.nameJa
    if (!other || other === facilityName.value) {
        return ''
    }
    return other
})

const address = computed(() => props.facility.contact?.address)

const addressLine1 = computed(() => {
    const value = address.value
    if (!value) return ''

    return isJapanese.value
        ? `${value.postalCode ?? ''} ${value.prefectureJa ?? ''}${value.cityJa ?? ''}${value.addressLine1Ja ?? ''}${value.addressLine2Ja ?? ''}`.trim()
        : `${value.addressLine1En ?? ''} ${value.addressLine2En ?? ''}`.trim()
})

const addressLine2 = computed(() => {
    const value = address.value
    if (!value || isJapanese.value) return ''

    return `${value.cityEn ?? ''}, ${value.prefectureEn ?? ''} ${value.postalCode ?? ''}`.trim()
})

/*
 * Every contact value goes through a normaliser rather than straight into an href. These are
 * volunteer-entered free text: websites arrive without a scheme (which an <a> reads as a
 * relative path, so the button silently navigated inside our own site), and several fields
 * carry placeholders like "none" that should show no control at all.
 */
const mapsUrl = computed(() => facilityMapsUrl(props.facility, isJapanese.value))
const website = computed(() => facilityWebsiteUrl(props.facility))
const websiteLabel = computed(() => facilityWebsiteLabel(props.facility))
const phone = computed(() => facilityPhone(props.facility, isJapanese.value))
const phoneHref = computed(() => facilityPhoneHref(props.facility))
const email = computed(() => facilityEmail(props.facility))
// Unknown payment is an empty list and shows nothing (#20).
const payment = computed(() => formatPaymentOptions(props.facility.paymentOptions, t))

// Languages the clinic itself supports, with or without a named doctor (#19, #21). Empty shows nothing.
const facilityLanguages = computed(() => joinListForLocale(
    spokenLanguageNames(props.facility.supportedLanguages ?? [], locale.value),
    locale.value
))

// Unknown hours are an empty list and show nothing. The note follows the reader's language (#294).
const hoursRows = computed(() => openingHoursRows(props.facility.openingHours, t))
// Today's row is marked in the browser only; the page is prerendered (#294).
const japanToday = useJapanToday()
const todayRow = computed(() => (japanToday.value ? openingDayOn(japanToday.value) : null))

function hoursRowClass(row: OpeningHoursRow): string[] {
    const classes = [row.closed ? 'text-primary-text-muted' : 'text-primary-text']
    if (row.day === todayRow.value) {
        classes.push('font-semibold')
    }
    return classes
}
const note = computed(() => visitorNote(props.facility, isJapanese.value))

// The clinic page's own type and gender, both Any at first. '' is Any.
const clinicTypeValue = ref<ProfessionalType | undefined>()
const clinicGenderValue = ref<DoctorGender | undefined>()

const clinicType = computed({
    get: () => clinicTypeValue.value ?? '',
    set: (value: string) => {
        clinicTypeValue.value = isProfessionalType(value) ? value : undefined
    }
})

const clinicGender = computed({
    get: () => clinicGenderValue.value ?? '',
    set: (value: string) => {
        clinicGenderValue.value = isDoctorGender(value) ? value : undefined
    }
})

/** A list of one has nothing to narrow, and a search already has the bar. */
const showClinicDoctorFilters = computed(() => props.filters === undefined
  && props.facility.healthcareProfessionals.length > 1)

/** Type is offered only where both doctors and dentists work, so it can narrow something. */
const clinicHasBothTypes = computed(() => {
    const types = new Set(props.facility.healthcareProfessionals.map(professionalTypeOf))
    return types.has(PROFESSIONAL_TYPE.DOCTOR) && types.has(PROFESSIONAL_TYPE.DENTIST)
})

const doctorFilters = computed<SearchFilters>(() => props.filters
  ?? { professionalType: clinicTypeValue.value, gender: clinicGenderValue.value })

const isFiltering = computed(() => hasProfessionalFilters(doctorFilters.value))

/** Matches first, each group in directory order. Without a filter, the order is unchanged. */
const orderedProfessionals = computed(() => {
    const all = props.facility.healthcareProfessionals.map(professional => ({
        professional,
        matches: isFiltering.value && matchesProfessional(professional, doctorFilters.value)
    }))
    return isFiltering.value ? [...all.filter(entry => entry.matches), ...all.filter(entry => !entry.matches)] : all
})

const matchingCount = computed(() => orderedProfessionals.value.filter(entry => entry.matches).length)

// Plural on the matching count: "1 of 6 matches", "2 of 6 match".
const matchCountText = computed(() => t('search.doctorsMatchShort', {
    n: matchingCount.value,
    total: orderedProfessionals.value.length
}, matchingCount.value))

const professionals = computed(() => orderedProfessionals.value.map(({ professional, matches }) => ({
    matches,
    id: professional.id,
    path: professionalPath(professional),
    name: formatHealthcareProfessionalName(professional.names, toGqlLocale(locale.value)),
    degrees: (professional.degrees ?? []).join(', '),
    specialties: (professional.specialties ?? [])
        .map(code => specialtiesStore.specialtyDisplayOptions.find(option => option.code === code)?.displayText)
        .filter((name): name is string => !!name)
        .join(listSeparator(locale.value)),
    languages: spokenLanguageNames(professional.spokenLanguages ?? [], locale.value),
    additionalInfo: professional.additionalInfoForPatients ?? '',
    updated: professional.updatedDate ? formatToReadableDate(professional.updatedDate, locale.value) : ''
})))

// In script rather than the template: i18n/cleanUnusedLocaleKeys.js only sees template t() calls with no second argument.
/* `healthcareProfessionals` is everyone the directory lists here, on search and on the clinic page. */
const listsNoDoctors = computed(() => !props.facility.healthcareProfessionals.length
  && !(props.facility.healthcareProfessionalIds ?? []).length)

const professionalsCountText = computed(() => t('search.professionalsAtFacility', professionals.value.length))

/** How many doctors the details show at first, and how many each "Show more" adds. */
const PROFESSIONALS_PAGE_SIZE = 5

const visibleProfessionalCount = ref(PROFESSIONALS_PAGE_SIZE)
const hiddenProfessionalCount = computed(() => Math.max(professionals.value.length - visibleProfessionalCount.value, 0))
const showMoreText = computed(() => t('search.showMoreProfessionals', {
    n: Math.min(hiddenProfessionalCount.value, PROFESSIONALS_PAGE_SIZE)
}))
const showAllText = computed(() => t('search.showAllProfessionals', { n: professionals.value.length }))

// The search panel reuses this component when the reader opens another clinic.
watch(() => props.facility.id, () => {
    visibleProfessionalCount.value = PROFESSIONALS_PAGE_SIZE
})

const professionalItems: HTMLElement[] = []

function setProfessionalItem(element: Element | ComponentPublicInstance | null, index: number) {
    if (element instanceof HTMLElement) {
        professionalItems[index] = element
    }
}

/** Reveals more doctors and moves focus to the first new one, so keyboard and screen reader users keep their place. */
async function revealProfessionals(count: number) {
    const firstNewIndex = visibleProfessionalCount.value
    visibleProfessionalCount.value = count
    await nextTick()
    professionalItems[firstNewIndex]?.focus()
}

function showMoreProfessionals() {
    return revealProfessionals(visibleProfessionalCount.value + PROFESSIONALS_PAGE_SIZE)
}

function showAllProfessionals() {
    return revealProfessionals(professionals.value.length)
}

function trackContact(name: 'Call clicked' | 'Website clicked' | 'Email clicked' | 'Maps clicked') {
    if (props.surface === 'search_details') noteSearchDetailsContact()
    track(name, { surface: props.surface })
}
</script>
