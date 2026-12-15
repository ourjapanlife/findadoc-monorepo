import { slugifySegment } from '@findadoc/web-base/utils/clinicPath'
import { isReservedHubSegment, LANGUAGE_FACET_SUFFIX, prefectureHubPathFromSlug } from './hubPath'
import { DOCTOR_GENDER, type DoctorGender } from '@findadoc/web-base/utils/searchMoreFilters'
import { Locale, Specialty } from '@findadoc/graphql'

/** Combinations below this professional count 404 and stay out of the sitemap. */
export const INDEXABLE_FACET_MIN_RESULTS = 3

const SPECIALTY_VALUES = Object.values(Specialty) as Specialty[]
const LOCALE_VALUES = (Object.values(Locale) as Locale[]).filter(locale => locale !== Locale.Und)

const specialtyToSlug = new Map<Specialty, string>()
const slugToSpecialty = new Map<string, Specialty>()

for (const specialty of SPECIALTY_VALUES) {
    const slug = slugifySegment(specialty.replaceAll('_', ' '))
    if (!slug) {
        continue
    }
    specialtyToSlug.set(specialty, slug)
    slugToSpecialty.set(slug, specialty)
}

const languageToSlug = new Map<Locale, string>()
const slugToLanguage = new Map<string, Locale>()

const languageNames = new Intl.DisplayNames(['en'], { type: 'language' })

function englishLanguageName(languageTag: string): string {
    try {
        return languageNames.of(languageTag.replace('-', '')) ?? languageTag
    } catch {
        return languageTag
    }
}

const tentativeLanguageSlugs = new Map<Locale, string>()
const languageSlugCounts = new Map<string, number>()

for (const locale of LOCALE_VALUES) {
    const languageTag = locale.split('_')[0] ?? locale
    const slug = `${slugifySegment(englishLanguageName(languageTag))}${LANGUAGE_FACET_SUFFIX}`
    tentativeLanguageSlugs.set(locale, slug)
    languageSlugCounts.set(slug, (languageSlugCounts.get(slug) ?? 0) + 1)
}

for (const locale of LOCALE_VALUES) {
    const tentative = tentativeLanguageSlugs.get(locale)
    if (!tentative) {
        continue
    }
    const region = locale.split('_')[1]?.toLowerCase()
    const slug = (languageSlugCounts.get(tentative) ?? 0) > 1 && region
        ? `${tentative.slice(0, -LANGUAGE_FACET_SUFFIX.length)}-${region}${LANGUAGE_FACET_SUFFIX}`
        : tentative
    languageToSlug.set(locale, slug)
    slugToLanguage.set(slug, locale)
}

/*
 * Doctors by gender in a prefecture, the one /search filter people search for by name
 * ("female doctors in Tokyo"). Only a gender on record counts, as on /search.
 */
const GENDER_FACET_SLUGS: Readonly<Record<DoctorGender, string>> = {
    [DOCTOR_GENDER.FEMALE]: 'female-doctors',
    [DOCTOR_GENDER.MALE]: 'male-doctors'
}

const GENDER_FACET_LABELS: Readonly<Record<DoctorGender, string>> = {
    [DOCTOR_GENDER.FEMALE]: 'Female Doctors',
    [DOCTOR_GENDER.MALE]: 'Male Doctors'
}

const slugToGender = new Map<string, DoctorGender>(
    (Object.entries(GENDER_FACET_SLUGS) as [DoctorGender, string][]).map(([gender, slug]) => [slug, gender])
)

export function isIndexableFacet(professionalCount: number): boolean {
    return professionalCount >= INDEXABLE_FACET_MIN_RESULTS
}

export function specialtyFacetSlug(specialty: Specialty): string | undefined {
    return specialtyToSlug.get(specialty)
}

export function specialtyFromFacetSlug(slug: string): Specialty | undefined {
    return slugToSpecialty.get(slug)
}

export function languageFacetSlug(locale: Locale): string | undefined {
    return languageToSlug.get(locale)
}

export function languageFromFacetSlug(slug: string): Locale | undefined {
    return slugToLanguage.get(slug)
}

export function genderFacetSlug(gender: DoctorGender): string {
    return GENDER_FACET_SLUGS[gender]
}

export function genderFromFacetSlug(slug: string): DoctorGender | undefined {
    return slugToGender.get(slug)
}

/** The English label a gender facet is indexed under ("Female Doctors"). */
export function genderFacetDisplayName(gender: DoctorGender): string {
    return GENDER_FACET_LABELS[gender]
}

export function languageFacetDisplayName(locale: Locale): string {
    const languageTag = locale.split('_')[0] ?? locale
    return englishLanguageName(languageTag)
}

/** Words a title keeps lower-case unless they come first ("Allergy and Immunology"). */
const TITLE_MINOR_WORDS = new Set(['and', 'of', 'or', 'the'])

export function specialtyFacetDisplayName(specialty: Specialty): string {
    return specialty
        .toLowerCase()
        .split('_')
        .map((word, index) => (index > 0 && TITLE_MINOR_WORDS.has(word) ? word : `${word.charAt(0).toUpperCase()}${word.slice(1)}`))
        .join(' ')
}

export function isFacetSecondSegment(slug: string): boolean {
    return Boolean(specialtyFromFacetSlug(slug) || languageFromFacetSlug(slug) || genderFromFacetSlug(slug))
}

export type PrefectureSecondSegment
    = | { kind: 'language', locale: Locale, slug: string }
      | { kind: 'specialty', specialty: Specialty, slug: string }
      | { kind: 'gender', gender: DoctorGender, slug: string }
      | { kind: 'city', slug: string }

export function parsePrefectureSecondSegment(slug: string): PrefectureSecondSegment | undefined {
    if (!slug) {
        return undefined
    }

    const locale = languageFromFacetSlug(slug)
    if (locale) {
        return { kind: 'language', locale, slug }
    }

    const specialty = specialtyFromFacetSlug(slug)
    if (specialty) {
        return { kind: 'specialty', specialty, slug }
    }

    const gender = genderFromFacetSlug(slug)
    if (gender) {
        return { kind: 'gender', gender, slug }
    }

    return { kind: 'city', slug }
}

export function specialtyFacetPathFromSlugs(
    prefectureSlug: string,
    specialty: Specialty
): string | undefined {
    const specialtySlug = specialtyFacetSlug(specialty)
    const prefecturePath = prefectureHubPathFromSlug(prefectureSlug)
    if (!specialtySlug || !prefecturePath) {
        return undefined
    }
    return `${prefecturePath}/${specialtySlug}`
}

export function languageFacetPathFromSlugs(
    prefectureSlug: string,
    locale: Locale
): string | undefined {
    const languageSlug = languageFacetSlug(locale)
    const prefecturePath = prefectureHubPathFromSlug(prefectureSlug)
    if (!languageSlug || !prefecturePath || isReservedHubSegment(prefectureSlug)) {
        return undefined
    }
    return `${prefecturePath}/${languageSlug}`
}

export function genderFacetPathFromSlugs(prefectureSlug: string, gender: DoctorGender): string | undefined {
    const prefecturePath = prefectureHubPathFromSlug(prefectureSlug)
    return prefecturePath ? `${prefecturePath}/${genderFacetSlug(gender)}` : undefined
}

/**
 * `/tokyo/english-speaking/dentistry`: one professional speaks the language and practises the
 * specialty. Japanese is left out: every listed doctor in Japan is on the specialty page.
 */
export function languageSpecialtyFacetPathFromSlugs(
    prefectureSlug: string,
    locale: Locale,
    specialty: Specialty
): string | undefined {
    if (locale === Locale.JaJp) {
        return undefined
    }
    const languagePath = languageFacetPathFromSlugs(prefectureSlug, locale)
    const specialtySlug = specialtyFacetSlug(specialty)
    return languagePath && specialtySlug ? `${languagePath}/${specialtySlug}` : undefined
}

/** The language and specialty a combined facet's second and third segments name, if they do. */
export function parseLanguageSpecialtySegments(
    languageSlug: string,
    specialtySlug: string
): { locale: Locale, specialty: Specialty } | undefined {
    const locale = languageFromFacetSlug(languageSlug)
    const specialty = specialtyFromFacetSlug(specialtySlug)
    return locale && specialty && locale !== Locale.JaJp ? { locale, specialty } : undefined
}
