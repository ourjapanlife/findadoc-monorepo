import {
    CareService,
    Locale,
    Specialty,
    SpecialtyCategory,
    type Facility,
    type HealthcareProfessional,
    type PaymentType
} from '@findadoc/graphql'
import {
    CARE_SERVICE_AREAS,
    careServicesInArea,
    formatJapanPhone,
    PHONE_DISPLAY,
    SPECIALTY_CATEGORY_MEMBERS,
    toJapanE164
} from '@findadoc/utils'
import { isSearchSort, type SearchSort } from '@findadoc/web-base/utils/nearMe'
import { openTimeSearchParam, parseOpenTime, type OpenStatus, type OpenTime } from '@findadoc/web-base/utils/searchOpenTime'
import {
    parseRegion,
    regionFromAreaValue,
    regionOfPrefecture,
    regionSearchParam,
    type JapanRegion
} from '@findadoc/web-base/utils/japanRegions'
import {
    buildPaymentParam,
    isDoctorGender,
    isInsuranceFilter,
    isProfessionalType,
    matchesDoctorGender,
    matchesInsurance,
    matchesPayment,
    matchesProfessionalType,
    parseFixedWord,
    parsePaymentParam,
    type DoctorGender,
    type InsuranceFilter,
    type ProfessionalType
} from '@findadoc/web-base/utils/searchMoreFilters'

/**
 * Client-side search over the whole directory.
 *
 * The API cannot filter facilities by location and exposes professionals only as ID lists, so
 * every search used to re-download the entire database and join it in memory. Loading it once
 * and filtering here makes every subsequent filter change instant and request-free. When the
 * server grows a location filter (findadoc-server: `cityEn`/`prefectureEn` on
 * `FacilitySearchFilters`), the store can swap this for a server query without touching the UI.
 */

export type FacilitySearchResult = Facility & {
    healthcareProfessionals: HealthcareProfessional[]
    /** Straight-line meters from the visitor, set only while results are sorted by distance. */
    distanceMeters?: number
    /**
     * How many professionals the directory lists here, matching or not, for "2 of 8 doctors
     * match". Set by `filterDirectory`.
     */
    listedProfessionalCount?: number
    /** Open, unknown, or closed for the "Open" pill. Set by the open-time sort; closed cards are dimmed. */
    openStatus?: OpenStatus
}

export interface SearchFilters {
    city?: string
    prefecture?: string
    /**
     * A region, picked before a prefecture. Alone, it matches every prefecture in the region;
     * a picked prefecture narrows it.
     */
    region?: JapanRegion
    /**
     * A specialty group, picked before a specialty, like a prefecture before a city. Alone,
     * it matches every specialty in the group; a picked specialty narrows it.
     */
    specialtyGroup?: SpecialtyCategory
    specialties?: Specialty[]
    /**
     * A service picked under a care area, like a specialty. It is a fact about the clinic, so it
     * narrows clinics and not doctors.
     */
    careServices?: CareService[]
    languages?: Locale[]
    /** Doctor (医師) or dentist (歯科医師). */
    professionalType?: ProfessionalType
    /** Only a gender on record matches. */
    gender?: DoctorGender
    /** A clinic filter: only a checked answer matches. */
    insurance?: InsuranceFilter
    /** A clinic filter: a clinic that takes any of these matches. */
    payments?: PaymentType[]
}

/**
 * The specialties a search matches: the picked ones, or every one in the picked group. A picked service
 * names no specialty, and a service-only care area has none, so both return undefined.
 */
export function effectiveSpecialties(filters: SearchFilters): readonly Specialty[] | undefined {
    if (filters.specialties?.length) return filters.specialties
    if (filters.careServices?.length || !filters.specialtyGroup) return undefined
    const members = SPECIALTY_CATEGORY_MEMBERS[filters.specialtyGroup]
    return members.length ? members : undefined
}

/**
 * The services a search matches: the picked one, or every service in the picked care area while no
 * specialty is picked. Undefined when services play no part.
 */
export function effectiveCareServices(filters: SearchFilters): readonly CareService[] | undefined {
    if (filters.careServices?.length) return filters.careServices
    if (filters.specialties?.length || !filters.specialtyGroup) return undefined
    const services = careServicesInArea(filters.specialtyGroup)
    return services.length ? services : undefined
}

export interface SearchQueryState extends SearchFilters {
    facilityId?: string
    /**
     * `near` sorts by distance from the visitor. The URL carries only the choice, never a
     * position: a shared link sorts for the person who opens it, from where they are.
     */
    sort?: SearchSort
    /** The "Open" pill. Omitted from the URL when it is the default, open now. */
    openTime?: OpenTime
    /** 1-based load-more page. Omitted from the URL when it is 1. */
    page?: number
}

/** Route query bag. Kept structural so this module does not import vue-router. */
export type SearchLocationQuery = Record<string, unknown>

function firstString(value: unknown): string | undefined {
    const single = Array.isArray(value) ? value[0] : value
    return typeof single === 'string' && single.length ? single : undefined
}

function slugify(value: string | null | undefined): string {
    return (value ?? '')
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/--+/g, '-')
        .replace(/[^\p{Letter}\p{Number}]+/gu, '-')
        .replace(/^-+|-+$/g, '')
}

/**
 * Location filters in the URL are slugs (`setagaya`, `tokyo`). The directory still stores
 * display names, so a selected value matches the English name, the Japanese name, or either
 * side's slug.
 */
function placeMatches(selected: string | undefined, en: string | undefined, ja: string | undefined): boolean {
    if (!selected) return true
    if (en === selected || ja === selected) return true

    const selectedSlug = slugify(selected)
    if (!selectedSlug) return false

    return slugify(en) === selectedSlug || slugify(ja) === selectedSlug
}

function matchesLocation(facility: Facility, filters: SearchFilters): boolean {
    const address = facility.contact?.address

    return placeMatches(filters.city, address?.cityEn, address?.cityJa)
      && placeMatches(filters.prefecture, address?.prefectureEn, address?.prefectureJa)
      && regionMatches(filters.region, address?.prefectureEn, address?.prefectureJa)
}

function regionMatches(selected: JapanRegion | undefined, en: string | undefined, ja: string | undefined): boolean {
    if (selected === undefined) return true
    return (regionOfPrefecture(en) ?? regionOfPrefecture(ja)) === selected
}

function intersects<T>(selected: readonly T[] | undefined, actual: readonly T[] | undefined): boolean {
    if (!selected?.length) return true
    return (actual ?? []).some(value => selected.includes(value))
}

/**
 * Whether one professional matches every doctor-level filter: specialty, language, type, and
 * gender. The clinic page and the details panel use it to put matches first.
 */
export function matchesProfessional(professional: HealthcareProfessional, filters: SearchFilters): boolean {
    return intersects(effectiveSpecialties(filters), professional.specialties)
      && intersects(filters.languages, professional.spokenLanguages)
      && matchesProfessionalType(professional, filters.professionalType)
      && matchesDoctorGender(professional, filters.gender)
}

/** True when a filter narrows the doctors, not only the clinics. */
export function hasProfessionalFilters(filters: SearchFilters): boolean {
    return Boolean(effectiveSpecialties(filters)?.length || filters.languages?.length || filters.professionalType
      || filters.gender)
}

/** Whether the facility lists one of the services a search asks for. An empty list is unknown and never matches. */
function offersCareService(facility: Facility, services: readonly CareService[] | undefined): boolean {
    return Boolean(services?.length) && (facility.careServices ?? []).some(service => services?.includes(service))
}

/** Insurance and payment are facts about the clinic, so they narrow clinics and never doctors. */
function matchesClinic(facility: Facility, filters: SearchFilters): boolean {
    return matchesInsurance(facility, filters.insurance) && matchesPayment(facility, filters.payments)
}

/** True when the facility itself lists every requested language. Facility languages name no doctor. */
function facilitySpeaksAll(facility: Facility, languages: readonly Locale[]): boolean {
    const supported = facility.supportedLanguages ?? []
    return languages.every(language => supported.includes(language))
}

/**
 * Facilities matching the location filters, each carrying the professionals who match the
 * specialty and language filters.
 *
 * A facility with no listed doctor is still a result: many come from the ministry's list
 * of institutions that accept foreign patients, and feedback fills in the doctors later.
 * - No specialty or language: every facility in the location, with whatever doctors it has.
 * - Language only: a facility that lists every requested language itself, or one with a
 *   matching doctor.
 * - A specialty, a type, or a gender: only facilities with a matching doctor, since a facility
 *   has none of those. Facility languages do not count there.
 * - Insurance and payment narrow the facilities and leave their doctors alone.
 * - A care area also matches a facility that offers one of its services, and a picked service
 *   matches only those. Such a facility carries the doctors who match the other doctor filters.
 * Facilities with a matching doctor come first, in directory order.
 */
export function filterDirectory(
    facilities: readonly Facility[],
    professionals: readonly HealthcareProfessional[],
    filters: SearchFilters
): FacilitySearchResult[] {
    const specialties = effectiveSpecialties(filters)
    const services = effectiveCareServices(filters)
    // The same doctor filters without the care area, for a facility that matches through a service.
    const otherDoctorFilters: SearchFilters = { ...filters, specialtyGroup: undefined, specialties: undefined }
    const listedProfessionalIds = new Set<string>()
    const matchingProfessionals = new Map<string, HealthcareProfessional>()
    const otherMatchingProfessionals = new Map<string, HealthcareProfessional>()
    for (const professional of professionals) {
        listedProfessionalIds.add(professional.id)
        if (matchesProfessional(professional, filters)) {
            matchingProfessionals.set(professional.id, professional)
        }
        if (services && matchesProfessional(professional, otherDoctorFilters)) {
            otherMatchingProfessionals.set(professional.id, professional)
        }
    }

    const languages = filters.languages ?? []
    const needsOtherDoctor = filters.professionalType !== undefined || filters.gender !== undefined
    const withDoctors: FacilitySearchResult[] = []
    const withoutDoctors: FacilitySearchResult[] = []
    for (const facility of facilities) {
        if (!matchesLocation(facility, filters) || !matchesClinic(facility, filters)) continue

        const professionalIds = facility.healthcareProfessionalIds ?? []
        const listedProfessionalCount = professionalIds.filter(id => listedProfessionalIds.has(id)).length
        const pick = (matching: Map<string, HealthcareProfessional>) => professionalIds
            .map(id => matching.get(id))
            .filter((professional): professional is HealthcareProfessional => !!professional)

        const bySpecialty = specialties ? pick(matchingProfessionals) : []
        if (bySpecialty.length) {
            withDoctors.push({ ...facility, healthcareProfessionals: bySpecialty, listedProfessionalCount })
            continue
        }

        // No care filter at all, or a facility that offers a requested service.
        const noCareFilter = !specialties && !services
        if (!noCareFilter && !offersCareService(facility, services)) continue

        const healthcareProfessionals = pick(noCareFilter ? matchingProfessionals : otherMatchingProfessionals)
        if (healthcareProfessionals.length) {
            withDoctors.push({ ...facility, healthcareProfessionals, listedProfessionalCount })
        } else if (!needsOtherDoctor && facilitySpeaksAll(facility, languages)) {
            withoutDoctors.push({ ...facility, healthcareProfessionals, listedProfessionalCount })
        }
    }

    return [...withDoctors, ...withoutDoctors]
}

/**
 * The care a search can still match once its care filter is dropped: the specialties of the matching
 * doctors and the services of the matching clinics. The picker offers only these, so a choice never
 * leads to an empty list.
 */
export function offeredCare(
    facilities: readonly Facility[],
    professionals: readonly HealthcareProfessional[],
    filters: SearchFilters
): { specialties: Specialty[], services: Set<CareService> } {
    const withoutCare = { ...filters, specialtyGroup: undefined, specialties: undefined, careServices: undefined }
    const specialties = new Set<Specialty>()
    const services = new Set<CareService>()
    for (const facility of filterDirectory(facilities, professionals, withoutCare)) {
        for (const service of facility.careServices ?? []) {
            services.add(service)
        }
        for (const professional of facility.healthcareProfessionals) {
            for (const specialty of professional.specialties ?? []) {
                specialties.add(specialty)
            }
        }
    }
    return { specialties: [...specialties], services }
}

const SPECIALTY_VALUES = Object.values(Specialty) as Specialty[]
const SPECIALTY_SET = new Set<string>(SPECIALTY_VALUES)
const LOCALE_VALUES = Object.values(Locale) as Locale[]
const LOCALE_SET = new Set<string>(LOCALE_VALUES)

const specialtyToParam = new Map<Specialty, string>()
const paramToSpecialty = new Map<string, Specialty>()
for (const specialty of SPECIALTY_VALUES) {
    const param = slugify(specialty.replaceAll('_', ' '))
    if (!param) continue
    specialtyToParam.set(specialty, param)
    paramToSpecialty.set(param, specialty)
}

const localeToLanguageParam = new Map<Locale, string>()
const languageParamToLocale = new Map<string, Locale>()
const localesByLanguage = new Map<string, Locale[]>()
for (const locale of LOCALE_VALUES) {
    const language = (locale.split('_')[0] ?? locale).toLowerCase()
    const group = localesByLanguage.get(language) ?? []
    group.push(locale)
    localesByLanguage.set(language, group)
}
for (const locale of LOCALE_VALUES) {
    const [languageTag, region] = locale.split('_')
    const language = (languageTag ?? locale).toLowerCase()
    const group = localesByLanguage.get(language) ?? []
    const param = group.length > 1 && region
        ? `${language}-${region.toLowerCase()}`
        : language
    localeToLanguageParam.set(locale, param)
    languageParamToLocale.set(param, locale)
    languageParamToLocale.set(locale, locale)
    languageParamToLocale.set(locale.toLowerCase(), locale)
}

export function specialtySearchParam(specialty: Specialty): string {
    return specialtyToParam.get(specialty) ?? specialty
}

export function languageSearchParam(locale: string): string {
    return localeToLanguageParam.get(locale as Locale) ?? locale
}

export function prefectureSearchParam(name: string): string {
    return slugify(name) || name
}

const GROUP_VALUES = Object.values(SpecialtyCategory) as SpecialtyCategory[]

/** `digestive-health` in the URL, like a specialty's param. */
export function specialtyGroupSearchParam(group: SpecialtyCategory): string {
    return group.toLowerCase().replaceAll('_', '-')
}

function parseSpecialtyGroup(raw: string | undefined): SpecialtyCategory | undefined {
    if (!raw) return undefined
    return GROUP_VALUES.find(group => group === raw || specialtyGroupSearchParam(group) === raw.toLowerCase())
}

const CARE_SERVICE_VALUES = Object.values(CareService) as CareService[]

/** `sti-testing` in the URL, like a care area's param. */
export function careServiceSearchParam(service: CareService): string {
    return service.toLowerCase().replaceAll('_', '-')
}

function parseCareService(raw: string | undefined): CareService | undefined {
    if (!raw) return undefined
    return CARE_SERVICE_VALUES.find(service => service === raw || careServiceSearchParam(service) === raw.toLowerCase())
}

function parseSpecialty(raw: string | undefined): Specialty | undefined {
    if (!raw) return undefined
    if (SPECIALTY_SET.has(raw)) return raw as Specialty
    return paramToSpecialty.get(raw.toLowerCase())
}

function parseLanguage(raw: string | undefined): Locale | undefined {
    if (!raw) return undefined
    if (LOCALE_SET.has(raw)) return raw as Locale
    return languageParamToLocale.get(raw.toLowerCase())
}

function parsePlace(raw: string | undefined): string | undefined {
    if (!raw) return undefined
    return slugify(raw) || raw
}

/** A region that contradicts the prefecture in the same link is dropped; the prefecture is narrower. */
function parseRegionFor(raw: string | undefined, prefecture: string | undefined): JapanRegion | undefined {
    const region = parseRegion(raw)
    const prefectureRegion = regionOfPrefecture(prefecture)
    if (region !== undefined && prefectureRegion !== undefined && region !== prefectureRegion) {
        return undefined
    }
    return region
}

function parseSort(raw: string | undefined): SearchSort | undefined {
    const sort = raw?.toLowerCase()
    return isSearchSort(sort) ? sort : undefined
}

function parsePage(raw: string | undefined): number | undefined {
    if (!raw || !/^\d+$/.test(raw)) return undefined
    const page = Number(raw)
    return Number.isInteger(page) && page > 1 ? page : undefined
}

/**
 * The care area a picked service sits under: the linked area when it holds the service, else the
 * service's first area. A `?service=prep` link then shows its area and service in the picker.
 */
function careAreaForService(service: CareService, linked: SpecialtyCategory | undefined): SpecialtyCategory {
    const areas = CARE_SERVICE_AREAS[service]
    return linked && areas.includes(linked) ? linked : areas[0] ?? SpecialtyCategory.SexualAndReproductiveHealth
}

/**
 * Reads the search state out of the URL, dropping anything that is not a real specialty or
 * language so a mistyped or stale link degrades to a broader search rather than an empty one.
 *
 * Human-readable params (`specialty=pediatrics&language=en&city=setagaya`) are the stored
 * form. GraphQL enum values (`DENTISTRY`, `en_US`) are still accepted so older links keep
 * working.
 */
export function parseSearchQuery(query: SearchLocationQuery): SearchQueryState {
    const specialty = parseSpecialty(firstString(query.specialty))
    // A specialty and a service are two answers to the same question; the specialty wins.
    const service = specialty ? undefined : parseCareService(firstString(query.service))
    const group = parseSpecialtyGroup(firstString(query.group))
    const language = parseLanguage(firstString(query.language))
    const placeParam = parsePlace(firstString(query.prefecture))
    // `?prefecture=kanto` is the homepage's whole-region option submitted before hydration.
    const regionFromPlace = regionFromAreaValue(placeParam)
    const prefecture = regionFromPlace === undefined ? placeParam : undefined

    return {
        city: parsePlace(firstString(query.city)),
        prefecture,
        region: parseRegionFor(firstString(query.region), prefecture) ?? regionFromPlace,
        specialtyGroup: service ? careAreaForService(service, group) : group,
        specialties: specialty ? [specialty] : undefined,
        careServices: service ? [service] : undefined,
        languages: language ? [language] : undefined,
        professionalType: parseFixedWord(firstString(query.type), isProfessionalType),
        gender: parseFixedWord(firstString(query.gender), isDoctorGender),
        insurance: parseFixedWord(firstString(query.insurance), isInsuranceFilter),
        payments: parsePaymentParam(firstString(query.payment)),
        facilityId: firstString(query.facility),
        page: parsePage(firstString(query.page)),
        sort: parseSort(firstString(query.sort)),
        openTime: parseOpenTime(firstString(query.open))
    }
}

/** The inverse of parseSearchQuery: only set keys are emitted, so clean URLs stay clean. */
export function buildSearchQuery(state: SearchQueryState): Record<string, string> {
    const query: Record<string, string> = {}

    if (state.specialtyGroup) query.group = specialtyGroupSearchParam(state.specialtyGroup)
    if (state.specialties?.[0]) query.specialty = specialtySearchParam(state.specialties[0])
    else if (state.careServices?.[0]) query.service = careServiceSearchParam(state.careServices[0])
    if (state.languages?.[0]) query.language = languageSearchParam(state.languages[0])
    if (state.region) query.region = regionSearchParam(state.region)
    if (state.prefecture) query.prefecture = prefectureSearchParam(state.prefecture)
    if (state.city) query.city = parsePlace(state.city) ?? state.city
    if (state.professionalType) query.type = state.professionalType
    if (state.gender) query.gender = state.gender
    if (state.insurance) query.insurance = state.insurance
    if (state.payments?.length) query.payment = buildPaymentParam(state.payments)
    if (state.sort) query.sort = state.sort
    const open = openTimeSearchParam(state.openTime)
    if (open) query.open = open
    if ((state.page ?? 1) > 1) query.page = String(state.page)
    if (state.facilityId) query.facility = state.facilityId

    return query
}

export function sameSearchQueryState(left: SearchLocationQuery, right: SearchLocationQuery): boolean {
    const a = parseSearchQuery(left)
    const b = parseSearchQuery(right)

    return a.city === b.city
      && a.prefecture === b.prefecture
      && a.region === b.region
      && a.specialtyGroup === b.specialtyGroup
      && (a.specialties?.[0] ?? '') === (b.specialties?.[0] ?? '')
      && (a.careServices?.[0] ?? '') === (b.careServices?.[0] ?? '')
      && (a.languages?.[0] ?? '') === (b.languages?.[0] ?? '')
      && a.professionalType === b.professionalType
      && a.gender === b.gender
      && a.insurance === b.insurance
      && buildPaymentParam(a.payments ?? []) === buildPaymentParam(b.payments ?? [])
      && a.facilityId === b.facilityId
      && a.sort === b.sort
      && a.openTime === b.openTime
      && (a.page ?? 1) === (b.page ?? 1)
}

export function hasActiveFilters(filters: SearchFilters): boolean {
    return !!(filters.city || filters.prefecture || filters.region || filters.specialtyGroup || filters.specialties?.length
      || filters.careServices?.length || filters.languages?.length || countMoreFilters(filters))
}

/** How many "More filters" are set: one per type, gender, and insurance, one per payment type. */
export function countMoreFilters(filters: SearchFilters): number {
    return [filters.professionalType, filters.gender, filters.insurance].filter(Boolean).length
      + (filters.payments?.length ?? 0)
}

/**
 * A Google Maps link that actually lands on the facility.
 *
 * Most rows carry a proper `/place/` URL and that is the best link there is — it opens the
 * business card. But some are a bare `google.com/maps?sca_esv=…` with tracking parameters and
 * no place at all (4 of 100 sampled against production), so the button opened Maps showing
 * nothing. Every facility does have exact coordinates, so those fall back to a name search
 * anchored at the clinic's own position: Google resolves the business, and the map is centred
 * on the right spot even when the name is ambiguous.
 */
const MAPS_PLACE_ID = /^[A-Za-z0-9_-]{8,}$/

/** A Places id from the facility row, else from query_place_id or place_id in the stored Maps URL. */
function facilityPlaceId(googlePlaceId: string | null | undefined, stored: string): string | null {
    const direct = (googlePlaceId ?? '').trim()
    if (MAPS_PLACE_ID.test(direct)) {
        return direct
    }
    let params: URLSearchParams
    try {
        params = new URL(stored).searchParams
    } catch {
        return null
    }
    const fromUrl = (params.get('query_place_id') ?? params.get('place_id') ?? '').trim()
    return MAPS_PLACE_ID.test(fromUrl) ? fromUrl : null
}

/**
 * The "Open in Maps" link. A stored place id opens that one place; a name search would also
 * list nearby clinics with similar names.
 */
export function facilityMapsUrl(facility: {
    nameEn?: string | null
    nameJa?: string | null
    mapLatitude?: number | null
    mapLongitude?: number | null
    googlePlaceId?: string | null
    contact?: { googleMapsUrl?: string | null } | null
}, preferJapanese = false): string {
    const stored = (facility.contact?.googleMapsUrl ?? '').trim()
    const nameEn = (facility.nameEn ?? '').trim()
    const nameJa = (facility.nameJa ?? '').trim()
    const name = (preferJapanese ? nameJa : nameEn) || nameEn || nameJa
    const { mapLatitude: lat, mapLongitude: lng } = facility
    const placeId = facilityPlaceId(facility.googlePlaceId, stored)

    if (placeId) {
        // Maps requires query; query_place_id decides which place opens.
        const query = name || (lat && lng ? `${lat},${lng}` : placeId)
        const params = new URLSearchParams([['api', '1'], ['query', query], ['query_place_id', placeId]])
        return `https://www.google.com/maps/search/?${params.toString()}`
    }

    // A place page is the best link there is, and a Google short link resolves to one.
    if (stored.includes('/place/') || /^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps)\//.test(stored)) {
        return stored
    }

    /*
     * Never fall back to the stored value here. What is left at this point is a tracking-param
     * search URL or, in one row, the literal string "google.maps" — which as an href is a
     * relative path into our own site, the same trap the website field had.
     */
    if (!lat || !lng) {
        return ''
    }

    return name
        ? `https://www.google.com/maps/search/${encodeURIComponent(name)}/@${lat},${lng},17z`
        : `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
}

/*
 * Contact values are volunteer-entered free text, so they arrive in shapes an <a href> cannot
 * use. These helpers decide both whether to show a control at all and what to link it to.
 */

/** Values that mean "we don't have one", entered instead of leaving the field blank. */
const PLACEHOLDER_CONTACT_VALUES = new Set(['none', 'n/a', 'na', '-', '--', 'tbd', 'unknown', 'email@email.com'])

function isPlaceholder(value: string): boolean {
    return !value || PLACEHOLDER_CONTACT_VALUES.has(value.trim().toLowerCase())
}

/**
 * A usable website URL, or an empty string when there is nothing worth linking.
 *
 * Many rows store a bare host such as `www.megurokhome.com`. Without a scheme the browser reads
 * that as a *relative* path, so the button navigated to `/search/www.megurokhome.com` instead of
 * leaving the site — which is the "website button sometimes does nothing" report.
 */
export function facilityWebsiteUrl(facility: Facility): string {
    const raw = (facility.contact?.website ?? '').trim()

    if (isPlaceholder(raw)) {
        return ''
    }

    /*
     * `http://` rather than `https://` for a bare host. Of the five scheme-less domains in
     * production, four serve both and redirect themselves to https, but www.suwa-pediatrics.com
     * has no working certificate — prefixing https there produced a browser security
     * interstitial instead of the clinic. http reaches 5 of 5, and modern browsers attempt the
     * upgrade themselves, so nothing that can be secure is left insecure.
     */
    const withScheme = /^https?:\/\//i.test(raw) ? raw : `http://${raw}`

    try {
        const url = new URL(withScheme)
        // A host with no dot is not a public site; it is someone's note to themselves.
        return url.hostname.includes('.') ? url.toString() : ''
    } catch {
        return ''
    }
}

/** The website as a human reads it: no scheme, no trailing slash. */
export function facilityWebsiteLabel(facility: Facility): string {
    const url = facilityWebsiteUrl(facility)
    if (!url) return ''

    return url.replace(/^https?:\/\//i, '').replace(/\/$/, '')
}

/**
 * The phone number as people read it, or an empty string.
 *
 * Phones are stored in E.164. Japanese pages show the national form a local caller dials
 * (`03-1234-5678`); every other locale shows `+81 3-1234-5678`, because visitors on an overseas
 * SIM cannot dial a domestic number. Hyphen placement comes from libphonenumber metadata.
 * A legacy row that does not parse is shown as stored until the backfill list is fixed.
 */
export function facilityPhone(facility: Facility, japanese = false): string {
    const raw = (facility.contact?.phone ?? '').trim()
    if (isPlaceholder(raw)) return ''

    const display = japanese ? PHONE_DISPLAY.NATIONAL : PHONE_DISPLAY.INTERNATIONAL
    const formatted = formatJapanPhone(raw, display)
    if (formatted !== null) return formatted

    // Needs enough digits to be a real number; Japanese numbers are 10 or 11.
    return (raw.match(/\d/g) ?? []).length >= 9 ? raw : ''
}

/**
 * The E.164 number for a `tel:` link (`+81312345678`), or an empty string.
 *
 * Always international so it connects from any SIM. A stored value that does not parse as a
 * Japanese number gets no link rather than one that may not connect.
 */
export function facilityPhoneHref(facility: Facility): string {
    const raw = (facility.contact?.phone ?? '').trim()
    if (isPlaceholder(raw)) return ''

    return toJapanE164(raw) ?? ''
}

/** A contactable email address, or an empty string. */
export function facilityEmail(facility: Facility): string {
    const raw = (facility.contact?.email ?? '').trim()
    return !isPlaceholder(raw) && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(raw) ? raw : ''
}
