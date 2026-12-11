import type { CareService, Facility, Specialty, SpecialtyCategory } from '@findadoc/graphql'
import {
    CARE_SERVICE_AREAS,
    CARE_SERVICE_LABELS,
    CARE_SERVICE_SEARCH_ALIASES,
    HIDDEN_SPECIALTIES,
    SPECIALTY_CATEGORY_LABELS,
    SPECIALTY_CATEGORY_SEARCH_ALIASES,
    SPECIALTY_GROUP,
    SPECIALTY_JA_ALIASES,
    SPECIALTY_LABELS,
    SPECIALTY_SEARCH_ALIASES,
    SYMPTOMS,
    specialtiesInGroup,
    type SymptomEntry
} from '@findadoc/utils'
import { matchDirectoryFacilities } from '~/utils/directoryFacilityMatch'
import { MATCH_RANK, matchRank, prepareText, type PreparedText } from '~/utils/searchTextMatch'

/**
 * The search box: one box that finds a symptom, a care area, a doctor specialty, a clinic
 * service, or a clinic by name. It runs on what the browser already holds, so typing sends no request,
 * and the text never leaves the page. A symptom suggests the departments that usually see it; picking
 * care sets the same filter as the lists.
 */

export const CARE_SUGGESTION_KIND = {
    AREA: 'area',
    SPECIALTY: 'specialty',
    SERVICE: 'service',
    CLINIC: 'clinic'
} as const

/** The symptom that led to a suggestion, so the list can file it under "For fever". */
export type SuggestedFor = { key: string, label: string }

export type CareSuggestion
    = | { kind: typeof CARE_SUGGESTION_KIND.AREA, code: SpecialtyCategory, label: string }
      | {
          kind: typeof CARE_SUGGESTION_KIND.SPECIALTY
          code: Specialty
          label: string
          area: SpecialtyCategory
          symptom?: SuggestedFor
      }
      | {
          kind: typeof CARE_SUGGESTION_KIND.SERVICE
          code: CareService
          label: string
          area: SpecialtyCategory
          symptom?: SuggestedFor
      }
      | { kind: typeof CARE_SUGGESTION_KIND.CLINIC, facility: Facility, label: string }

export type CareSearchResult = {
    suggestions: CareSuggestion[]
    /** A matched symptom can be an emergency: show the 119 / #7119 notice first. */
    emergency: boolean
    /** Thoughts of suicide or self-harm: show the 119 and crisis-line notice first. */
    crisis: boolean
}

/** At most this many rows in all, care first. */
export const CARE_SEARCH_LIMIT = 8
/** Care takes up to this many rows when clinics match too, so a clinic name is never pushed off the list. */
const CARE_ROWS_WITH_CLINICS = 5
/** Departments listed under one symptom. */
const ROWS_PER_SYMPTOM = 4

/** The care the current results offer, already labelled in the reader's language. */
export type CareSearchChoices = {
    areas: readonly { code: SpecialtyCategory, label: string }[]
    specialties: readonly { code: Specialty, label: string }[]
    services: readonly { code: CareService, label: string }[]
    /** A symptom's label in the reader's language. */
    symptomLabel: (key: string) => string
    /** Words people type for a symptom in the reader's language, on top of the shared aliases. */
    symptomWords?: (key: string) => readonly string[]
}

/** The words in a `symptomSearchWords.*` message, which separates them with semicolons. */
export function splitSearchWords(message: string): string[] {
    return message.split(/[;；]/).map(word => word.trim()).filter(Boolean)
}

/**
 * Whether the text is long enough to search. One letter matches most of the list; one kanji or kana
 * (歯, 目) can already name a department.
 */
export function isCareSearchText(text: string): boolean {
    const prepared = prepareText(text)
    return prepared.folded.length >= 2 || (prepared.wide && prepared.folded.length > 0)
}

function areaNames(code: SpecialtyCategory, label: string): string[] {
    const labels = SPECIALTY_CATEGORY_LABELS[code]
    return [label, labels.nameEn, labels.nameJa, ...SPECIALTY_CATEGORY_SEARCH_ALIASES[code] ?? []]
}

function specialtyNames(code: Specialty, label: string): string[] {
    const labels = SPECIALTY_LABELS[code]
    return [label, labels.nameEn, labels.nameJa, ...SPECIALTY_JA_ALIASES[code], ...SPECIALTY_SEARCH_ALIASES[code] ?? []]
}

function serviceNames(code: CareService, label: string): string[] {
    const labels = CARE_SERVICE_LABELS[code]
    return [label, labels.nameEn, labels.nameJa, ...CARE_SERVICE_SEARCH_ALIASES[code]]
}

type Ranked = { rank: number, suggestion: CareSuggestion }

function serviceSuggestion(code: CareService, label: string, symptom?: SuggestedFor): CareSuggestion | undefined {
    const area = CARE_SERVICE_AREAS[code][0]
    return area === undefined ? undefined : { kind: CARE_SUGGESTION_KIND.SERVICE, code, label, area, symptom }
}

function specialtySuggestion(code: Specialty, label: string, symptom?: SuggestedFor): CareSuggestion {
    return { kind: CARE_SUGGESTION_KIND.SPECIALTY, code, label, area: SPECIALTY_GROUP[code], symptom }
}

/** The departments and services a symptom points to, limited to what the current results offer. */
function symptomRows(entry: SymptomEntry, choices: CareSearchChoices): CareSuggestion[] {
    const symptom = { key: entry.key, label: choices.symptomLabel(entry.key) }
    const services = (entry.services ?? []).flatMap(code => {
        const offered = choices.services.find(option => option.code === code)
        const suggestion = offered && serviceSuggestion(code, offered.label, symptom)
        return suggestion ? [suggestion] : []
    })
    const specialties = entry.specialties.flatMap(code => {
        const offered = choices.specialties.find(option => option.code === code)
        return offered ? [specialtySuggestion(code, offered.label, symptom)] : []
    })
    return [...services, ...specialties].slice(0, ROWS_PER_SYMPTOM)
}

type SymptomMatches = { ranked: Ranked[], emergency: boolean, crisis: boolean }

function symptomNames(entry: SymptomEntry, choices: CareSearchChoices): string[] {
    return [choices.symptomLabel(entry.key), ...entry.aliases, ...choices.symptomWords?.(entry.key) ?? []]
}

const raisesNotice = (entry: SymptomEntry) => entry.emergency === true || entry.crisis === true

/**
 * Whether the whole text is a name of a symptom that raises no notice: "ho" is cough in Vietnamese.
 * Then an emergency or crisis entry counts only when one of its names starts with the text, so a word
 * that is one letter from "muốn chết" or starts "hụt hơi" does not raise a notice.
 */
function namesOrdinarySymptom(choices: CareSearchChoices, text: PreparedText): boolean {
    return SYMPTOMS.some(entry => !raisesNotice(entry)
      && symptomNames(entry, choices).some(name => prepareText(name).folded === text.folded))
}

type NoticeContext = { ordinary: boolean, toned: PreparedText | undefined }

/**
 * Whether an emergency or crisis entry that matched stays a match. Text that is exactly an ordinary symptom
 * needs a name that starts with it. Text typed with accents or tones must match with them kept, so "từ từ"
 * (gradually) does not raise the notice for "tự tử" (suicide); text typed without them still does.
 */
function noticeHolds(rank: number, names: string[], context: NoticeContext): boolean {
    if (context.ordinary && rank !== MATCH_RANK.START) return false
    return context.toned === undefined || matchRank(names, context.toned) !== undefined
}

function matchSymptoms(choices: CareSearchChoices, text: PreparedText, typed: string): SymptomMatches {
    const ranked: Ranked[] = []
    let emergency = false
    let crisis = false
    const toned = prepareText(typed, true)
    const context: NoticeContext = {
        ordinary: namesOrdinarySymptom(choices, text),
        toned: toned.folded === text.folded ? undefined : toned
    }
    for (const entry of SYMPTOMS) {
        const names = symptomNames(entry, choices)
        const rank = matchRank(names, text)
        if (rank === undefined || (raisesNotice(entry) && !noticeHolds(rank, names, context))) continue
        emergency ||= entry.emergency === true
        crisis ||= entry.crisis === true
        ranked.push(...symptomRows(entry, choices).map(suggestion => ({ rank, suggestion })))
    }
    return { ranked, emergency, crisis }
}

function matchListed(choices: CareSearchChoices, text: PreparedText): Ranked[] {
    const ranked: Ranked[] = []
    for (const { code, label } of choices.areas) {
        const rank = matchRank(areaNames(code, label), text)
        if (rank !== undefined) ranked.push({ rank, suggestion: { kind: CARE_SUGGESTION_KIND.AREA, code, label } })
    }
    for (const { code, label } of choices.services) {
        const rank = matchRank(serviceNames(code, label), text)
        const suggestion = serviceSuggestion(code, label)
        if (rank !== undefined && suggestion) ranked.push({ rank, suggestion })
    }
    for (const { code, label } of choices.specialties) {
        const rank = HIDDEN_SPECIALTIES.has(code) ? undefined : matchRank(specialtyNames(code, label), text)
        if (rank !== undefined) ranked.push({ rank, suggestion: specialtySuggestion(code, label) })
    }
    return ranked
}

function careKey(suggestion: CareSuggestion): string {
    return suggestion.kind === CARE_SUGGESTION_KIND.CLINIC ? suggestion.facility.id : `${suggestion.kind}:${suggestion.code}`
}

/**
 * Care and clinics that match the text: care first, then clinics, at most `CARE_SEARCH_LIMIT` rows. Only
 * care the current results offer is suggested, so a pick never leads to an empty list. A care row the
 * text names directly wins over the same row suggested for a symptom.
 */
export function careSearch(
    text: string,
    choices: CareSearchChoices,
    facilities: readonly Facility[],
    clinicLabel: (facility: Facility) => string
): CareSearchResult {
    if (!isCareSearchText(text)) {
        return { suggestions: [], emergency: false, crisis: false }
    }
    const prepared = prepareText(text)
    const symptoms = matchSymptoms(choices, prepared, text)
    // A stable sort keeps symptoms, then areas, services, and specialties, in that order within a rank.
    const ranked = [...symptoms.ranked, ...matchListed(choices, prepared)].sort((a, b) => a.rank - b.rank)
    const seen = new Set<string>()
    const care = ranked.map(entry => entry.suggestion).filter(suggestion => {
        const key = careKey(suggestion)
        if (seen.has(key)) return false
        seen.add(key)
        return true
    })
    const clinics = matchDirectoryFacilities(facilities, text, CARE_SEARCH_LIMIT)
        .map(facility => ({ kind: CARE_SUGGESTION_KIND.CLINIC, facility, label: clinicLabel(facility) }) as const)
    const careRows = clinics.length ? Math.max(CARE_ROWS_WITH_CLINICS, CARE_SEARCH_LIMIT - clinics.length) : CARE_SEARCH_LIMIT
    const shownCare = care.slice(0, careRows)
    return {
        suggestions: [...shownCare, ...clinics.slice(0, CARE_SEARCH_LIMIT - shownCare.length)],
        emergency: symptoms.emergency,
        crisis: symptoms.crisis
    }
}

/** The care filter a picked suggestion sets, the same values the lists hold. */
export type CareFilter = {
    specialtyGroup: SpecialtyCategory
    specialties: Specialty[] | undefined
    careServices: CareService[] | undefined
}

/**
 * The filter for a picked area, specialty, or service. A specialty or service keeps the area already picked
 * when that area holds it (contraception under Women's Health stays there), and otherwise takes its own.
 */
export function careFilterForSuggestion(
    suggestion: Exclude<CareSuggestion, { kind: typeof CARE_SUGGESTION_KIND.CLINIC }>,
    currentArea: SpecialtyCategory | undefined
): CareFilter {
    switch (suggestion.kind) {
        case CARE_SUGGESTION_KIND.AREA:
            return { specialtyGroup: suggestion.code, specialties: undefined, careServices: undefined }
        case CARE_SUGGESTION_KIND.SPECIALTY: {
            const keep = currentArea !== undefined && specialtiesInGroup(currentArea).includes(suggestion.code)
            const specialtyGroup = keep ? currentArea : suggestion.area
            return { specialtyGroup, specialties: [suggestion.code], careServices: undefined }
        }
        default: {
            const keep = currentArea !== undefined && CARE_SERVICE_AREAS[suggestion.code].includes(currentArea)
            const specialtyGroup = keep ? currentArea : suggestion.area
            return { specialtyGroup, specialties: undefined, careServices: [suggestion.code] }
        }
    }
}

/** Care picked in the homepage box: its label and the /search query it adds. */
export type PickedCare = { label: string, query: Record<string, string> }
