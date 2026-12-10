/* eslint-disable camelcase -- These keys are the Umami dashboard names. Renaming one splits history. */

import { FacilityCorrectionReason, type PaymentType } from '@findadoc/graphql'
import { LISTING_COUNT_CAP, findPiiInEvent } from '~/utils/analyticsPrivacy'
import {
    facilityEmail,
    facilityMapsUrl,
    facilityPhone,
    facilityWebsiteUrl,
    type FacilitySearchResult
} from '~/utils/searchDirectory'
import {
    DOCTOR_GENDERS,
    INSURANCE_FILTERS,
    PROFESSIONAL_TYPES,
    paymentSearchParam,
    type DoctorGender,
    type InsuranceFilter,
    type ProfessionalType
} from '~/utils/searchMoreFilters'

/**
 * Every product event and the only properties it may carry.
 *
 * Umami stores this against a visitor. Values are closed lists or listing counts.
 * A name, phone, email, address, url, free-text query, or record id is not a value
 * this module can send: the allowlist drops the whole event first, and `findPiiInEvent`
 * (`analyticsPrivacy.ts`) refuses anything that is not a fixed label or a count after that.
 */

const YES_NO = ['yes', 'no'] as const
const BROWSE_KIND = ['specialty', 'prefecture', 'all', 'popular'] as const
/** What kind of suggestion the typed search picked. Never the text, and never which care. */
export const CARE_SEARCH_KIND = ['area', 'specialty', 'service', 'clinic'] as const
const CLINIC_FROM = ['results', 'hub', 'doctor'] as const
const DOCTOR_FROM = ['results', 'hub', 'search_details', 'clinic'] as const
const CONTACT_SURFACE = ['search_details', 'clinic'] as const
const FILTER_FROM = ['filter_bar', 'empty_results', 'filter_chips'] as const
const RESULT_OUTCOME = ['empty', 'some'] as const
const MAP_STATE = ['shown', 'hidden'] as const
const NEAR_ME_RESULT = ['located', 'denied', 'unavailable', 'off'] as const
const BACK_FROM = ['clinic', 'doctor'] as const
const RELATED_KIND = ['specialty', 'language'] as const
const RELATED_FROM = ['clinic', 'doctor'] as const
const CRUMB_LEVEL = ['home', 'prefecture', 'city'] as const
const SITE_LANGUAGES = ['en', 'ja', 'zh', 'vi', 'ko', 'tl', 'ne', 'id', 'pt', 'fr', 'ru', 'de', 'it'] as const
const NOT_FOUND_AREA = ['clinic', 'doctor', 'area', 'other'] as const
const NOT_FOUND_TO = ['home', 'search'] as const
const SUBMIT_REASON = ['validation', 'server'] as const
const CORRECTION_VARIANT = ['error', 'confirm'] as const

/** The More filters on /search (#336). */
export const MORE_FILTER = ['type', 'gender', 'insurance', 'payment'] as const
/** The payment types as their URL words (`paymentSearchParam`). A test keeps the two lists equal. */
export const PAYMENT_FILTER_WORDS = ['cash', 'credit-card', 'debit-card', 'electronic-money', 'qr-code'] as const
/** The same fixed words the URL carries. */
const MORE_FILTER_VALUE = [
    ...PROFESSIONAL_TYPES,
    ...DOCTOR_GENDERS,
    ...INSURANCE_FILTERS,
    ...PAYMENT_FILTER_WORDS
] as const
const FILTER_ACTION = ['set', 'unset'] as const
const FILTER_CLICK_FROM = ['filter_sheet', 'filter_chips'] as const

type SiteLanguage = typeof SITE_LANGUAGES[number]
type RuntimeField = readonly string[] | 'count'

export const eventCatalog = {
    'Search submitted': {
        has_specialty: YES_NO,
        has_language: YES_NO,
        has_region: YES_NO,
        has_prefecture: YES_NO,
        has_more_options: YES_NO
    },
    'Browse clicked': {
        kind: BROWSE_KIND
    },
    'Filters opened': null,
    'Care search picked': {
        kind: CARE_SEARCH_KIND
    },
    'Filters changed': {
        has_specialty: YES_NO,
        has_language: YES_NO,
        has_region: YES_NO,
        has_prefecture: YES_NO,
        has_city: YES_NO,
        has_type: YES_NO,
        has_gender: YES_NO,
        has_insurance: YES_NO,
        has_payment: YES_NO
    },
    /*
     * One More filter picked or dropped (#336). The doctor's gender here is the filter word the
     * visitor clicked, not anything about the visitor.
     */
    'Filter clicked': {
        filter: MORE_FILTER,
        value: MORE_FILTER_VALUE,
        action: FILTER_ACTION,
        from: FILTER_CLICK_FROM
    },
    'Filter unavailable': {
        control: ['city', 'specialty'] as const
    },
    'Filters cleared': {
        from: FILTER_FROM
    },
    'Results shown': {
        outcome: RESULT_OUTCOME,
        has_filters: YES_NO
    },
    'Load more results': {
        shown: 'count' as const,
        total: 'count' as const
    },
    'Search failed': null,
    'Search retried': null,
    'Clinic opened': {
        from: CLINIC_FROM
    },
    'Doctor opened': {
        from: DOCTOR_FROM
    },
    'Clinic viewed': {
        has_phone: YES_NO,
        has_website: YES_NO,
        has_email: YES_NO,
        has_maps: YES_NO,
        has_professionals: YES_NO
    },
    'Doctor viewed': {
        has_facility: YES_NO,
        has_specialty: YES_NO,
        has_language: YES_NO
    },
    'Map toggled': {
        state: MAP_STATE
    },
    'Map failed': null,
    // The outcome only. The position itself is never an event property.
    'Near me': {
        result: NEAR_ME_RESULT
    },
    'Map pin clicked': null,
    'Call clicked': {
        surface: CONTACT_SURFACE
    },
    'Website clicked': {
        surface: CONTACT_SURFACE
    },
    'Email clicked': {
        surface: CONTACT_SURFACE
    },
    'Maps clicked': {
        surface: CONTACT_SURFACE
    },
    'Details closed': {
        acted: YES_NO
    },
    'Back to search': {
        from: BACK_FROM
    },
    'Related clicked': {
        kind: RELATED_KIND,
        from: RELATED_FROM
    },
    'Breadcrumb clicked': {
        level: CRUMB_LEVEL
    },
    'Language switched': {
        to: SITE_LANGUAGES
    },
    'Not found': {
        area: NOT_FOUND_AREA
    },
    'Not found escaped': {
        to: NOT_FOUND_TO
    },
    'Submit completed': null,
    'Submit rejected': {
        reason: SUBMIT_REASON
    },
    // The clinic page correction form (#22). Reason flags only: the values a visitor types never leave the form.
    'Correction opened': {
        variant: CORRECTION_VARIANT
    },
    'Correction submitted': {
        wrong_city: YES_NO,
        closed: YES_NO,
        wrong_languages: YES_NO,
        wrong_payment: YES_NO,
        wrong_contact: YES_NO,
        duplicate: YES_NO,
        other: YES_NO
    },
    'Correction rejected': {
        reason: SUBMIT_REASON
    },
    // The appointment flow is not built yet. The button records the click and stays put.
    'Clinic landing book': null
} as const

type Catalog = typeof eventCatalog

type FieldValue<F> = F extends 'count'
    ? number
    : F extends readonly (infer Value)[]
        ? Value
        : never

export type EventProps = {
    [Name in keyof Catalog]: Catalog[Name] extends null
        ? Record<string, never>
        : { [Key in keyof Catalog[Name]]: FieldValue<Catalog[Name][Key]> }
}

export function yesNo(value: boolean): 'yes' | 'no' {
    return value ? 'yes' : 'no'
}

export function searchSubmittedProps(input: {
    specialty: boolean
    language: boolean
    region: boolean
    prefecture: boolean
    moreOptions: boolean
}): EventProps['Search submitted'] {
    return {
        has_specialty: yesNo(input.specialty),
        has_language: yesNo(input.language),
        has_region: yesNo(input.region),
        has_prefecture: yesNo(input.prefecture),
        has_more_options: yesNo(input.moreOptions)
    }
}

export function resultsShownProps(
    outcome: EventProps['Results shown']['outcome'],
    hasFilters: boolean
): EventProps['Results shown'] {
    return {
        outcome,
        has_filters: yesNo(hasFilters)
    }
}

export function searchFilterFlags(filters: {
    specialtyGroup?: string
    specialties?: readonly unknown[]
    careServices?: readonly unknown[]
    languages?: readonly unknown[]
    region?: string
    prefecture?: string
    city?: string
    professionalType?: string
    gender?: string
    insurance?: string
    payments?: readonly unknown[]
}): EventProps['Filters changed'] {
    return {
        // A care area alone is still a specialty filter (#277). Which area or service is never sent (#430).
        has_specialty: yesNo(Boolean(filters.specialties?.length || filters.careServices?.length
          || filters.specialtyGroup)),
        has_language: yesNo(Boolean(filters.languages?.length)),
        has_region: yesNo(Boolean(filters.region)),
        has_prefecture: yesNo(Boolean(filters.prefecture)),
        has_city: yesNo(Boolean(filters.city)),
        has_type: yesNo(Boolean(filters.professionalType)),
        has_gender: yesNo(Boolean(filters.gender)),
        has_insurance: yesNo(Boolean(filters.insurance)),
        has_payment: yesNo(Boolean(filters.payments?.length))
    }
}

type SegmentFilter = Exclude<typeof MORE_FILTER[number], 'payment'>
type FilterClickFrom = typeof FILTER_CLICK_FROM[number]
type PaymentFilterWord = typeof PAYMENT_FILTER_WORDS[number]

function isPaymentFilterWord(value: string): value is PaymentFilterWord {
    return (PAYMENT_FILTER_WORDS as readonly string[]).includes(value)
}

type SegmentWord = ProfessionalType | DoctorGender | InsuranceFilter

/**
 * A doctor type, gender, or insurance segment: the word picked, or the word dropped when the
 * segment goes back to Any. Null when nothing changed.
 */
export function segmentFilterClickedProps(
    filter: SegmentFilter,
    before: SegmentWord | undefined,
    after: SegmentWord | undefined,
    from: FilterClickFrom
): EventProps['Filter clicked'] | null {
    if (before === after) return null
    if (after !== undefined) return { filter, value: after, action: 'set', from }
    return before === undefined ? null : { filter, value: before, action: 'unset', from }
}

/**
 * The one payment type that a click turned on or off, as its URL word. Null when the lists are
 * the same, or when more than one type changed, which a single click cannot do.
 */
export function paymentFilterClickedProps(
    before: readonly PaymentType[],
    after: readonly PaymentType[],
    from: FilterClickFrom
): EventProps['Filter clicked'] | null {
    const added = after.filter(type => !before.includes(type))
    const removed = before.filter(type => !after.includes(type))
    const changed = [...added, ...removed]
    if (changed.length !== 1 || changed[0] === undefined) return null
    const word = paymentSearchParam(changed[0])
    if (!isPaymentFilterWord(word)) return null
    return { filter: 'payment', value: word, action: added.length === 1 ? 'set' : 'unset', from }
}

/**
 * Yes/no only, using the same normalisers as the buttons. A placeholder phone
 * ("none") is a no, because the page does not offer a way to call.
 */
export function clinicViewedProps(facility: FacilitySearchResult): EventProps['Clinic viewed'] {
    return {
        has_phone: yesNo(Boolean(facilityPhone(facility))),
        has_website: yesNo(Boolean(facilityWebsiteUrl(facility))),
        has_email: yesNo(Boolean(facilityEmail(facility))),
        has_maps: yesNo(Boolean(facilityMapsUrl(facility))),
        has_professionals: yesNo(facility.healthcareProfessionals.length > 0)
    }
}

/** One yes/no per correction reason code. Reasons are a closed list, so they are safe to send. */
export function correctionSubmittedProps(
    reasons: readonly FacilityCorrectionReason[]
): EventProps['Correction submitted'] {
    const has = (reason: FacilityCorrectionReason) => yesNo(reasons.includes(reason))
    return {
        wrong_city: has(FacilityCorrectionReason.WrongCity),
        closed: has(FacilityCorrectionReason.Closed),
        wrong_languages: has(FacilityCorrectionReason.WrongLanguages),
        wrong_payment: has(FacilityCorrectionReason.WrongPayment),
        wrong_contact: has(FacilityCorrectionReason.WrongContact),
        duplicate: has(FacilityCorrectionReason.Duplicate),
        other: has(FacilityCorrectionReason.Other)
    }
}

export function doctorViewedProps(professional: {
    facilities?: readonly unknown[] | null
    specialties?: readonly unknown[] | null
    spokenLanguages?: readonly unknown[] | null
}): EventProps['Doctor viewed'] {
    return {
        has_facility: yesNo(Boolean(professional.facilities?.length)),
        has_specialty: yesNo(Boolean(professional.specialties?.length)),
        has_language: yesNo(Boolean(professional.spokenLanguages?.length))
    }
}

const LOCALE_TO_SITE_LANGUAGE = {
    en_US: 'en',
    ja_JP: 'ja',
    zh_CN: 'zh',
    vi_VN: 'vi',
    ko_KR: 'ko',
    tl_PH: 'tl',
    ne_NP: 'ne',
    id_ID: 'id',
    pt_BR: 'pt',
    fr_FR: 'fr',
    ru_RU: 'ru',
    de_DE: 'de',
    it_IT: 'it'
} as const satisfies Record<string, SiteLanguage>

/** Site UI locale only. Spoken-language filters are not a value here. */
export function siteLanguage(code: string): SiteLanguage | null {
    return LOCALE_TO_SITE_LANGUAGE[code as keyof typeof LOCALE_TO_SITE_LANGUAGE] ?? null
}

const RESERVED_ROOTS = new Set([
    'search',
    'about',
    'submit',
    'login',
    'terms',
    'npo',
    'insurance',
    'privacypolicy',
    'my-page',
    'u',
    'doctor',
    'clinic',
    '404'
])

function pathSegments(path: string): string[] {
    const pathname = path.split(/[?#]/)[0] ?? ''
    return pathname.split('/').filter(Boolean)
}

/**
 * Which kind of url missed. The path itself stays here: people type names into
 * the address bar, and that string must not be an event property.
 */
export function notFoundArea(path: string): EventProps['Not found']['area'] {
    const segments = pathSegments(path)
    const root = segments[0] ?? ''
    if (root === 'clinic') return 'clinic'
    if (root === 'doctor') return 'doctor'
    if (root && !RESERVED_ROOTS.has(root) && segments.length <= 3) return 'area'
    return 'other'
}

/** Home, prefecture, and city crumbs only. The current-page label is the listing name and is not a link. */
export function breadcrumbLevel(to: string): EventProps['Breadcrumb clicked']['level'] | null {
    const segments = pathSegments(to)
    if (segments.length === 0) return 'home'
    const root = segments[0]
    if (!root || RESERVED_ROOTS.has(root)) return null
    if (segments.length === 1) return 'prefecture'
    if (segments.length === 2) return 'city'
    return null
}

let searchDetailsContacted = false

export function noteSearchDetailsContact(): void {
    searchDetailsContacted = true
}

export function resetSearchDetailsContact(): void {
    searchDetailsContacted = false
}

export function takeSearchDetailsActed(): 'yes' | 'no' {
    const acted = yesNo(searchDetailsContacted)
    searchDetailsContacted = false
    return acted
}

export function track<Name extends keyof Catalog>(
    ...args: Catalog[Name] extends null
        ? [name: Name]
        : [name: Name, props: EventProps[Name]]
): void {
    const name = args[0]
    const props = (args as [Name, Record<string, unknown>?])[1]
    const payload = acceptedPayload(name, props)
    if (!payload) return
    // The catalog should make this unreachable. If a list ever gains a personal value, nothing is sent.
    if (findPiiInEvent(name, payload) !== null) return
    deliver(name, payload)
}

/** Sends a More filter click, or nothing when the click changed nothing. */
export function trackFilterClicked(props: EventProps['Filter clicked'] | null): void {
    if (props) {
        track('Filter clicked', props)
    }
}

function acceptedPayload(
    name: string,
    props: Record<string, unknown> | undefined
): Record<string, string | number> | null {
    if (!Object.hasOwn(eventCatalog, name)) return null

    const spec = eventCatalog[name as keyof Catalog]
    if (spec === null) {
        return props && Object.keys(props).length > 0 ? null : {}
    }

    const fields = spec as unknown as Record<string, RuntimeField>
    const allowed = Object.keys(fields)
    const received = props ?? {}
    const receivedKeys = Object.keys(received)
    const keysMatch = receivedKeys.length === allowed.length
      && receivedKeys.every(key => Object.hasOwn(fields, key))
    if (!keysMatch) return null

    const payload: Record<string, string | number> = {}
    for (const key of allowed) {
        const cleaned = cleanField(fields[key] as RuntimeField, received[key])
        if (cleaned === null) return null
        payload[key] = cleaned
    }
    return payload
}

function cleanField(field: RuntimeField, value: unknown): string | number | null {
    if (field === 'count') return cleanCount(value)
    if (typeof value !== 'string') return null
    return field.includes(value) ? value : null
}

function cleanCount(value: unknown): number | null {
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) return null
    return Math.min(value, LISTING_COUNT_CAP)
}

function deliver(name: string, payload: Record<string, string | number>): void {
    if (typeof window === 'undefined' || typeof window.umami?.track !== 'function') return

    try {
        if (Object.keys(payload).length === 0) {
            window.umami.track(name)
            return
        }
        window.umami.track(name, payload)
    } catch {
        // A tracker failure must not block the click that reported it.
    }
}
