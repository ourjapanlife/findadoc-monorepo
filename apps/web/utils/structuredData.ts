import { OpeningDay, Specialty, type OpeningHours } from '@findadoc/graphql'
import { DEFAULT_LOCALE_CODE, isDirectoryPrerenderLocale, LOCALE_CODES, localizedPath } from '@findadoc/web-base/utils/localePath'
import { facilityPath } from '@findadoc/web-base/utils/clinicPath'
import { linkPathInLocale } from './directoryLocales'
import { isJapaneseLocale } from '@findadoc/web-base/utils/activeLocale'
import { canonicalUrl } from './seo'
import type { FacilitySearchResult } from '@findadoc/web-base/utils/searchDirectory'
import {
    CONTACT_EMAIL,
    NPO_LEGAL_NAME,
    NPO_REGISTRATION_NUMBER,
    ORGANIZATION_FOUNDING_YEAR,
    ORGANIZATION_PROFILE_URLS,
    SITE_LOGO,
    SITE_LOGO_SIZE,
    SITE_ORIGIN,
    SITE_TITLE
} from '@findadoc/web-base/utils/site'

/**
 * JSON-LD for facility, professional, and directory pages.
 *
 * Every value is something the page already shows, or a schema.org identifier for
 * that value. Empty contact fields stay off the graph: a placeholder phone the
 * clinic page hides must not reappear here.
 */

export type JsonLdNode = Record<string, unknown>

export type BilingualAddress = {
    addressLine1En?: string | null
    addressLine2En?: string | null
    addressLine1Ja?: string | null
    addressLine2Ja?: string | null
    cityEn?: string | null
    cityJa?: string | null
    prefectureEn?: string | null
    prefectureJa?: string | null
    postalCode?: string | null
}

export type MedicalClinicInput = {
    name: string
    alternateName?: string
    pagePath: string
    telephone?: string
    email?: string
    websiteUrl?: string
    mapsUrl?: string
    address?: BilingualAddress | null
    japanese?: boolean
    latitude?: number | null
    longitude?: number | null
    /** BCP 47 codes for languages the clinic page lists. */
    availableLanguage?: readonly string[]
    /** Published opening hours in Japan time. Empty means unknown and stays off the graph. */
    openingHours?: readonly Pick<OpeningHours, 'day' | 'opens' | 'closes'>[] | null
    /** Specialties of the clinic's listed professionals, as the clinic page names them. */
    specialties?: readonly PhysicianSpecialtyInput[]
}

export type PhysicianSpecialtyInput = {
    code: Specialty
    /** The specialty label rendered on the page. Unmapped codes use this text. */
    label: string
}

export type WorksForInput = {
    name: string
    pagePath: string
    city?: string
    prefecture?: string
}

export type PhysicianInput = {
    name: string
    alternateName?: string
    pagePath: string
    specialties?: readonly PhysicianSpecialtyInput[]
    /** BCP 47 codes for languages the professional page lists. */
    knowsLanguage?: readonly string[]
    worksFor?: readonly WorksForInput[]
}

export type BreadcrumbInput = {
    label: string
    /** Omitted on the current page. The list still points `item` at `currentPath`. */
    to?: string
}

/**
 * schema.org MedicalSpecialty, where our enum corresponds.
 * Anything else stays the label the page shows.
 *
 * @see https://schema.org/MedicalSpecialty
 */
const SCHEMA_MEDICAL_SPECIALTY: Partial<Record<Specialty, readonly string[]>> = {
    [Specialty.Anesthesiology]: ['https://schema.org/Anesthesia'],
    [Specialty.Cardiology]: ['https://schema.org/Cardiovascular'],
    [Specialty.ChildPsychiatry]: ['https://schema.org/Psychiatric'],
    [Specialty.CosmeticSurgery]: ['https://schema.org/PlasticSurgery'],
    [Specialty.Dentistry]: ['https://schema.org/Dentistry'],
    [Specialty.Dermatology]: ['https://schema.org/Dermatology'],
    [Specialty.DiagnosticRadiology]: ['https://schema.org/Radiography'],
    [Specialty.EmergencyMedicine]: ['https://schema.org/Emergency'],
    [Specialty.EndocrinologyAndDiabetes]: ['https://schema.org/Endocrine'],
    [Specialty.EntSpecialist]: ['https://schema.org/Otolaryngologic'],
    [Specialty.FamilyMedicine]: ['https://schema.org/PrimaryCare'],
    [Specialty.Gastroenterology]: ['https://schema.org/Gastroenterologic'],
    [Specialty.GeneralMedicine]: ['https://schema.org/PrimaryCare'],
    [Specialty.Geriatrics]: ['https://schema.org/Geriatric'],
    [Specialty.Hematology]: ['https://schema.org/Hematologic'],
    [Specialty.Hepatology]: ['https://schema.org/Gastroenterologic'],
    [Specialty.InfectiousDiseases]: ['https://schema.org/Infectious'],
    [Specialty.MedicalGenetics]: ['https://schema.org/Genetic'],
    [Specialty.MedicalOncology]: ['https://schema.org/Oncologic'],
    [Specialty.Nephrology]: ['https://schema.org/Renal'],
    [Specialty.Neurology]: ['https://schema.org/Neurologic'],
    [Specialty.ObstetricsAndGynecology]: [
        'https://schema.org/Gynecologic',
        'https://schema.org/Obstetric'
    ],
    [Specialty.Ophthalmology]: ['https://schema.org/Ophthalmology'],
    [Specialty.Optometry]: ['https://schema.org/Optometric'],
    [Specialty.OralSurgery]: ['https://schema.org/Dentistry'],
    [Specialty.Orthodontics]: ['https://schema.org/Dentistry'],
    [Specialty.OrthopedicSurgery]: ['https://schema.org/Musculoskeletal'],
    [Specialty.Otolaryngology]: ['https://schema.org/Otolaryngologic'],
    [Specialty.Pathology]: ['https://schema.org/Pathology'],
    [Specialty.PediatricDentistry]: ['https://schema.org/Dentistry', 'https://schema.org/Pediatric'],
    [Specialty.Pediatrics]: ['https://schema.org/Pediatric'],
    [Specialty.Pharmacy]: ['https://schema.org/PharmacySpecialty'],
    [Specialty.Physiotherapy]: ['https://schema.org/Physiotherapy'],
    [Specialty.PlasticSurgery]: ['https://schema.org/PlasticSurgery'],
    [Specialty.Psychiatry]: ['https://schema.org/Psychiatric'],
    [Specialty.Pulmonology]: ['https://schema.org/Pulmonary'],
    [Specialty.RadiationOncology]: ['https://schema.org/Oncologic'],
    [Specialty.Rheumatology]: ['https://schema.org/Rheumatologic'],
    [Specialty.Surgery]: ['https://schema.org/Surgical'],
    [Specialty.Urology]: ['https://schema.org/Urologic']
}

const SCHEMA_DAY_OF_WEEK: Readonly<Record<OpeningDay, string>> = {
    [OpeningDay.Monday]: 'https://schema.org/Monday',
    [OpeningDay.Tuesday]: 'https://schema.org/Tuesday',
    [OpeningDay.Wednesday]: 'https://schema.org/Wednesday',
    [OpeningDay.Thursday]: 'https://schema.org/Thursday',
    [OpeningDay.Friday]: 'https://schema.org/Friday',
    [OpeningDay.Saturday]: 'https://schema.org/Saturday',
    [OpeningDay.Sunday]: 'https://schema.org/Sunday',
    [OpeningDay.PublicHoliday]: 'https://schema.org/PublicHolidays'
}

/** schema.org Time has no 24:00. A block that runs to midnight closes at 23:59, as Google documents. */
function schemaTime(value: string): string {
    return value === '24:00' ? '23:59' : value
}

/**
 * One `OpeningHoursSpecification` per published block. A day with no block is closed once any block
 * is known, which is what schema.org assumes for a day that is not listed. A `23:59–24:00` block
 * would close at 23:59 too, an empty block, so it is left out.
 */
export function openingHoursSpecification(
    blocks: readonly Pick<OpeningHours, 'day' | 'opens' | 'closes'>[] | null | undefined
): JsonLdNode[] {
    return (blocks ?? [])
        .map(block => ({ day: block.day, opens: schemaTime(block.opens), closes: schemaTime(block.closes) }))
        .filter(block => block.opens !== block.closes)
        .map(block => ({
            '@type': 'OpeningHoursSpecification',
            dayOfWeek: SCHEMA_DAY_OF_WEEK[block.day],
            opens: block.opens,
            closes: block.closes
        }))
}

function omitEmpty(node: JsonLdNode): JsonLdNode {
    const result: JsonLdNode = {}
    for (const [key, value] of Object.entries(node)) {
        if (value === undefined || value === null || value === '') {
            continue
        }
        if (Array.isArray(value) && value.length === 0) {
            continue
        }
        result[key] = value
    }
    return result
}

function distinctText(value: string | undefined, primary: string): string | undefined {
    const text = value?.trim() ?? ''
    if (!text || text === primary.trim()) {
        return undefined
    }
    return text
}

function firstText(...values: (string | null | undefined)[]): string {
    for (const value of values) {
        const text = value?.trim() ?? ''
        if (text) {
            return text
        }
    }
    return ''
}

function joinAddress(parts: readonly (string | null | undefined)[]): string {
    return parts
        .map(part => part?.trim() ?? '')
        .filter(part => part.length > 0)
        .join(' ')
}

function postalAddress(input: {
    streetAddress?: string
    addressLocality?: string
    addressRegion?: string
    postalCode?: string
}): JsonLdNode | undefined {
    const streetAddress = input.streetAddress?.trim() ?? ''
    const addressLocality = input.addressLocality?.trim() ?? ''
    const addressRegion = input.addressRegion?.trim() ?? ''
    const postalCode = input.postalCode?.trim() ?? ''

    if (!streetAddress && !addressLocality && !addressRegion && !postalCode) {
        return undefined
    }

    return omitEmpty({
        '@type': 'PostalAddress',
        streetAddress,
        addressLocality,
        addressRegion,
        postalCode,
        addressCountry: 'JP'
    })
}

function addressFromBilingual(
    address: BilingualAddress | null | undefined,
    japanese: boolean
): JsonLdNode | undefined {
    if (!address) {
        return undefined
    }

    return postalAddress({
        streetAddress: japanese
            ? joinAddress([address.addressLine1Ja, address.addressLine2Ja])
            : joinAddress([address.addressLine1En, address.addressLine2En]),
        addressLocality: japanese
            ? firstText(address.cityJa, address.cityEn)
            : firstText(address.cityEn, address.cityJa),
        addressRegion: japanese
            ? firstText(address.prefectureJa, address.prefectureEn)
            : firstText(address.prefectureEn, address.prefectureJa),
        postalCode: address.postalCode ?? ''
    })
}

/**
 * The map link is hidden when a coordinate is missing or zero. Geo follows that.
 */
function geoCoordinates(
    latitude: number | null | undefined,
    longitude: number | null | undefined
): JsonLdNode | undefined {
    if (typeof latitude !== 'number' || typeof longitude !== 'number') {
        return undefined
    }
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        return undefined
    }
    if (latitude === 0 || longitude === 0) {
        return undefined
    }

    return {
        '@type': 'GeoCoordinates',
        latitude,
        longitude
    }
}

export function medicalSpecialtyValues(items: readonly PhysicianSpecialtyInput[]): string[] {
    const seen = new Set<string>()
    const values: string[] = []

    for (const item of items) {
        const label = item.label.trim()
        if (!label) {
            continue
        }

        // Only MedicalSpecialty members: a code with none (Internal Medicine) is left out, not written as text.
        for (const value of SCHEMA_MEDICAL_SPECIALTY[item.code] ?? []) {
            if (seen.has(value)) {
                continue
            }
            seen.add(value)
            values.push(value)
        }
    }

    return values
}

/**
 * Languages the page can name, as IETF BCP 47 (`en_US` → `en-US`).
 * Codes outside `knownCodes` are not rendered as chips, so they are left out.
 */
export function displayedLanguageCodes(
    codes: readonly (string | null | undefined)[],
    knownCodes: readonly string[]
): string[] {
    const known = new Set(knownCodes)
    const seen = new Set<string>()
    const result: string[] = []

    for (const code of codes) {
        const value = code?.trim() ?? ''
        if (!value || !known.has(value) || seen.has(value)) {
            continue
        }
        seen.add(value)
        result.push(value.replaceAll('_', '-'))
    }

    return result
}

/**
 * The languages a clinic page shows: the clinic's own list, then its doctors'. A clinic with no
 * listed doctor still names the languages it supports.
 */
export function facilityLanguageCodes(
    facility: {
        supportedLanguages?: readonly (string | null)[] | null
        healthcareProfessionals: readonly { spokenLanguages?: readonly (string | null)[] | null }[]
    },
    knownCodes: readonly string[]
): string[] {
    return displayedLanguageCodes([
        ...(facility.supportedLanguages ?? []),
        ...facility.healthcareProfessionals.flatMap(professional => professional.spokenLanguages ?? [])
    ], knownCodes)
}

export function medicalClinicJsonLd(input: MedicalClinicInput): JsonLdNode {
    const pageUrl = input.pagePath.startsWith('http://') || input.pagePath.startsWith('https://')
        ? input.pagePath
        : canonicalUrl(input.pagePath)
    const languages = input.availableLanguage ?? []
    const specialties = medicalSpecialtyValues(input.specialties ?? [])

    return {
        '@context': 'https://schema.org',
        '@type': 'MedicalClinic',
        '@id': pageUrl,
        name: input.name.trim(),
        url: pageUrl,
        ...omitEmpty({
            alternateName: distinctText(input.alternateName, input.name),
            telephone: input.telephone?.trim(),
            email: input.email?.trim(),
            sameAs: input.websiteUrl?.trim(),
            hasMap: input.mapsUrl?.trim(),
            address: addressFromBilingual(input.address, input.japanese === true),
            geo: geoCoordinates(input.latitude, input.longitude),
            // availableLanguage is not a MedicalClinic property; knowsLanguage is, through Organization.
            knowsLanguage: languages.length > 0 ? [...languages] : undefined,
            medicalSpecialty: specialties.length > 0 ? specialties : undefined,
            openingHoursSpecification: openingHoursSpecification(input.openingHours)
        })
    }
}

function worksForClinic(entry: WorksForInput): JsonLdNode {
    const pageUrl = canonicalUrl(entry.pagePath)

    return omitEmpty({
        '@type': 'MedicalClinic',
        '@id': pageUrl,
        name: entry.name.trim(),
        url: pageUrl,
        address: postalAddress({
            addressLocality: entry.city,
            addressRegion: entry.prefecture
        })
    })
}

export function physicianJsonLd(input: PhysicianInput): JsonLdNode {
    const pageUrl = canonicalUrl(input.pagePath)
    const specialties = medicalSpecialtyValues(input.specialties ?? [])
    const languages = input.knowsLanguage ?? []
    const worksFor = (input.worksFor ?? [])
        .filter(entry => entry.name.trim().length > 0)
        .map(worksForClinic)

    return {
        '@context': 'https://schema.org',
        // One type only. schema.org files IndividualPhysician under Organization, so adding Person
        // makes the node both. IndividualPhysician carries medicalSpecialty, practicesAt, and
        // knowsLanguage; Person carries neither of the first two.
        '@type': 'IndividualPhysician',
        '@id': pageUrl,
        name: input.name.trim(),
        url: pageUrl,
        ...omitEmpty({
            alternateName: distinctText(input.alternateName, input.name),
            medicalSpecialty: specialties.length > 0 ? specialties : undefined,
            knowsLanguage: languages.length > 0 ? [...languages] : undefined,
            practicesAt: worksFor.length > 0 ? worksFor : undefined
        })
    }
}

export function breadcrumbListJsonLd(
    items: readonly BreadcrumbInput[],
    currentPath: string,
    localeCode: string = DEFAULT_LOCALE_CODE
): JsonLdNode {
    const crumbs = items.filter(item => item.label.trim().length > 0)
    // The same targets as the visible breadcrumb links.
    const pathOf = (path: string) => linkPathInLocale(path, localeCode)

    return {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: crumbs.map((item, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name: item.label.trim(),
            item: canonicalUrl(pathOf(item.to ?? currentPath))
        }))
    }
}

export type ItemListEntry = {
    name: string
    /** Unlocalized directory path, such as a clinic page. */
    path: string
}

/**
 * The clinics a hub or facet page lists, in page order. Clinic pages are generated in
 * English and Japanese only, so a hub in another locale points at the English clinic page.
 */
export function itemListJsonLd(
    entries: readonly ItemListEntry[],
    localeCode: string = DEFAULT_LOCALE_CODE
): JsonLdNode {
    const itemLocale = isDirectoryPrerenderLocale(localeCode) ? localeCode : DEFAULT_LOCALE_CODE
    const items = entries.filter(entry => entry.name.trim().length > 0)

    return {
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        numberOfItems: items.length,
        itemListElement: items.map((entry, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name: entry.name.trim(),
            url: canonicalUrl(localizedPath(entry.path, itemLocale))
        }))
    }
}

/** A hub's clinic cards as ItemList entries, named in the page's language. */
export function facilityItemListEntries(
    facilities: readonly FacilitySearchResult[],
    localeCode: string
): ItemListEntry[] {
    const japanese = isJapaneseLocale(localeCode)
    return facilities.map(facility => ({
        name: japanese
            ? firstText(facility.nameJa, facility.nameEn)
            : firstText(facility.nameEn, facility.nameJa),
        path: facilityPath(facility)
    }))
}

export type MedicalWebPageInput = {
    title: string
    description: string
    /** Unlocalized, such as `/guides/bringing-medicine`. */
    path: string
    localeCode: string
    reviewer: string
    reviewerRole: string
    /** `YYYY-MM-DD`. */
    lastReviewed: string
}

/** A reviewed guide: who checked it and when, so readers and search engines can see it. */
export function medicalWebPageJsonLd(input: MedicalWebPageInput): JsonLdNode {
    return {
        '@context': 'https://schema.org',
        '@type': 'MedicalWebPage',
        name: input.title,
        description: input.description,
        url: canonicalUrl(localizedPath(input.path, input.localeCode)),
        inLanguage: input.localeCode,
        lastReviewed: input.lastReviewed,
        reviewedBy: { '@type': 'Person', name: input.reviewer, jobTitle: input.reviewerRole },
        publisher: { '@id': `${SITE_ORIGIN}/#organization` }
    }
}

export type FaqEntry = {
    question: string
    answer: string
}

/** Questions a facet page answers from its own list. Rendered on the page as well. */
export function faqPageJsonLd(entries: readonly FaqEntry[]): JsonLdNode {
    return {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: entries.map(entry => ({
            '@type': 'Question',
            name: entry.question,
            acceptedAnswer: { '@type': 'Answer', text: entry.answer }
        }))
    }
}

export function organizationJsonLd(): JsonLdNode {
    return {
        '@context': 'https://schema.org',
        '@type': 'NGO',
        '@id': `${SITE_ORIGIN}/#organization`,
        name: SITE_TITLE,
        legalName: NPO_LEGAL_NAME,
        url: `${SITE_ORIGIN}/`,
        // The mark itself, not a social card, so a search result or an assistant shows it.
        logo: {
            '@type': 'ImageObject',
            url: SITE_LOGO,
            contentUrl: SITE_LOGO,
            width: SITE_LOGO_SIZE,
            height: SITE_LOGO_SIZE,
            caption: SITE_TITLE
        },
        email: CONTACT_EMAIL,
        foundingDate: ORGANIZATION_FOUNDING_YEAR,
        identifier: {
            '@type': 'PropertyValue',
            name: 'Corporate number (法人番号)',
            value: NPO_REGISTRATION_NUMBER
        },
        areaServed: {
            '@type': 'Country',
            name: 'Japan'
        },
        // The registered office is a virtual office and is not published.
        // Country is the fact the site states; the street address stays on request.
        address: {
            '@type': 'PostalAddress',
            addressCountry: 'JP'
        },
        contactPoint: {
            '@type': 'ContactPoint',
            contactType: 'customer support',
            email: CONTACT_EMAIL,
            url: `${SITE_ORIGIN}/contact`,
            areaServed: 'JP',
            availableLanguage: [...LOCALE_CODES]
        },
        sameAs: [...ORGANIZATION_PROFILE_URLS]
    }
}

/** The site itself, published by the organization. The home page carries it in every locale. */
export function websiteJsonLd(localeCode: string): JsonLdNode {
    return {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        '@id': `${SITE_ORIGIN}/#website`,
        name: SITE_TITLE,
        url: `${SITE_ORIGIN}/`,
        inLanguage: localeCode,
        publisher: { '@id': `${SITE_ORIGIN}/#organization` }
    }
}

/** `<` is escaped so a name cannot close the surrounding script tag. */
export function serializeJsonLd(data: JsonLdNode): string {
    return JSON.stringify(data).replace(/</g, '\\u003c')
}

export function jsonLdScript(key: string, data: JsonLdNode) {
    return {
        key,
        type: 'application/ld+json' as const,
        innerHTML: serializeJsonLd(data)
    }
}
