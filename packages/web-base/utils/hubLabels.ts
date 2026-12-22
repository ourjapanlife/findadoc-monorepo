import type { Locale, Specialty } from '@findadoc/graphql'
import type { DoctorGender } from '@findadoc/web-base/utils/searchMoreFilters'
import { chinesePlaceName } from '@findadoc/web-base/utils/chinesePlaceName'
import { DEFAULT_LOCALE_CODE } from '@findadoc/web-base/utils/localePath'
import { languageName } from '@findadoc/web-base/utils/languageName'

const KANJI_PLACE_NAME_LOCALE_CODES = new Set(['ja-JP', 'zh-CN'])

/** True for the locales that write Japanese place names in kanji: Japanese and Chinese. */
export function usesKanjiPlaceNames(uiLocale: string): boolean {
    return KANJI_PLACE_NAME_LOCALE_CODES.has(uiLocale)
}

/** A Japanese place name as this locale writes it: Simplified characters for Chinese. */
export function kanjiPlaceName(nameJa: string, uiLocale: string): string {
    return uiLocale === 'zh-CN' ? chinesePlaceName(nameJa) : nameJa
}

/** The address parts a search card summarises. */
export interface CardAddress {
    cityEn?: string | null
    cityJa?: string | null
    prefectureEn?: string | null
    prefectureJa?: string | null
}

/**
 * The short place line on a search card. Japanese and Chinese read the kanji, prefecture first,
 * when it names the same places as the romaji; a city with only a romaji name keeps the romaji
 * line, so the city is not lost. `isJapanese` is true on every Japanese locale.
 */
export function cardAddressSummary(address: CardAddress, uiLocale: string, isJapanese: boolean): string {
    const kanjiComplete = Boolean(address.prefectureJa) && (Boolean(address.cityJa) || !address.cityEn)
    if (isJapanese || (usesKanjiPlaceNames(uiLocale) && kanjiComplete)) {
        return kanjiPlaceName(`${address.prefectureJa ?? ''}${address.cityJa ?? ''}`, uiLocale)
    }
    return [address.cityEn, address.prefectureEn].filter(Boolean).join(', ')
}

/**
 * A place name for a hub page. Japanese reads the kanji name, and Chinese reads it in
 * Simplified forms (东京都, 爱知县). Every other locale gets the romaji name: the directory
 * holds no Hangul, Vietnamese, or other spellings.
 */
export function hubPlaceName(nameEn: string, nameJa: string | null | undefined, uiLocale: string): string {
    return usesKanjiPlaceNames(uiLocale) && nameJa ? kanjiPlaceName(nameJa, uiLocale) : nameEn
}

/** `ALLERGY_AND_IMMUNOLOGY` → `allergyAndImmunology`, the key under `specialties` in the locale files. */
export function specialtyMessageKey(specialty: Specialty): string {
    return specialty
        .toLowerCase()
        .replace(/_([a-z])/g, (_match, letter: string) => letter.toUpperCase())
}

export type HubFacetLabelSource = {
    /** A language × specialty facet is named by its specialty; the page adds the language. */
    kind: 'specialty' | 'language' | 'gender' | 'languageSpecialty'
    /** English facet label, as indexed today ("Dentistry", "English", "Female Doctors"). */
    label: string
    specialty?: Specialty
    locale?: Locale
    gender?: DoctorGender
}

/** Message keys for "Female Doctors" and "Male Doctors". */
const GENDER_FACET_MESSAGE_KEYS: Readonly<Record<DoctorGender, string>> = {
    female: 'hubPage.femaleDoctors',
    male: 'hubPage.maleDoctors'
}

type Translate = (key: string) => string

/** The fields `hubFacetLabel` reads, copied off a facet so a chip does not carry its facilities. */
export function hubFacetLabelSource(facet: HubFacetLabelSource): HubFacetLabelSource {
    return { kind: facet.kind, label: facet.label, specialty: facet.specialty, locale: facet.locale, gender: facet.gender }
}

/**
 * A facet's name in the reader's language. Languages use `Intl.DisplayNames` ("英語").
 * Specialties use the `specialties` messages, which name the department ("歯科", "牙科"),
 * except in English, which keeps the field name ("Dentistry") inside the search-phrased title.
 */
export function hubFacetLabel(facet: HubFacetLabelSource, uiLocale: string, t: Translate): string {
    if (facet.kind === 'language') {
        return facet.locale ? languageName(facet.locale, uiLocale) : facet.label
    }
    if (facet.kind === 'gender') {
        return facet.gender ? t(GENDER_FACET_MESSAGE_KEYS[facet.gender]) : facet.label
    }
    if (!facet.specialty || uiLocale === DEFAULT_LOCALE_CODE) {
        return facet.label
    }
    return t(`specialties.${specialtyMessageKey(facet.specialty)}`)
}
