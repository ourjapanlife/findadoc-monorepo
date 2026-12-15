import { pairedPrefectureEn, pairedPrefectureJa } from '@findadoc/web-base/stores/locationsStore'
import { listPrefectureJapanEn, listPrefectureJapanJa } from '@findadoc/web-base/utils/prefectureNames'
import { matchOfficialCity, type CityOption } from '@findadoc/web-base/utils/cityOptions'

export type FacilityMapsFillTarget = {
    nameEn: string
    nameJa: string
    postalCode: string
    prefectureEn: string
    prefectureJa: string
    cityId: string
    cityEn: string
    cityJa: string
    addressLine1En: string
    addressLine1Ja: string
    mapLatitude: string
    mapLongitude: string
}

export type MapsFillSource = {
    nameEn: string | null
    nameJa: string | null
    postalCode: string | null
    prefectureEn: string | null
    prefectureJa: string | null
    cityEn: string | null
    cityJa: string | null
    streetEn: string | null
    streetJa: string | null
    latitude: number | null
    longitude: number | null
}

const JAPANESE_SCRIPT = /[\u3040-\u30ff\u3400-\u9fff]/

/**
 * Values to copy into facility fields that are still empty.
 * A field the moderator already typed is left alone.
 * The pin is copied only when both pin fields are empty.
 */
export function fillEmptyFacilityFields(
    current: FacilityMapsFillTarget,
    source: MapsFillSource
): Partial<FacilityMapsFillTarget> {
    const patch: Partial<FacilityMapsFillTarget> = {}
    assignScripted(current.nameEn, source.nameEn, 'nameEn', patch)
    assignScripted(current.nameJa, source.nameJa, 'nameJa', patch)
    assignScripted(current.nameEn, source.nameJa, 'nameEn', patch)
    assignScripted(current.nameJa, source.nameEn, 'nameJa', patch)

    const postal = normalizePostalCode(source.postalCode)
    if (postal && !current.postalCode.trim()) {
        patch.postalCode = postal
    }

    const prefectureJa = officialPrefecture(source.prefectureJa, listPrefectureJapanJa)
    const prefectureEn = officialPrefecture(source.prefectureEn, listPrefectureJapanEn)
    if (!current.prefectureJa.trim()) {
        const nextJa = prefectureJa || pairedPrefectureJa(prefectureEn ?? '')
        if (nextJa) {
            patch.prefectureJa = nextJa
        }
    }
    if (!current.prefectureEn.trim()) {
        const nextEn = prefectureEn || pairedPrefectureEn(patch.prefectureJa ?? prefectureJa ?? '')
        if (nextEn) {
            patch.prefectureEn = nextEn
        }
    }

    if (!cityIsSet(current)) {
        assignScripted(current.cityEn, source.cityEn, 'cityEn', patch)
        assignScripted(current.cityJa, source.cityJa, 'cityJa', patch)
        assignScripted(current.cityEn, source.cityJa, 'cityEn', patch)
        assignScripted(current.cityJa, source.cityEn, 'cityJa', patch)
    }

    // The address line holds the street only. The city, prefecture, and country have their own fields.
    const placeNames = [source.cityEn, source.cityJa, source.prefectureEn, source.prefectureJa, prefectureEn, prefectureJa]
    const streetEn = streetOnly(source.streetEn, placeNames)
    const streetJa = streetOnly(source.streetJa, placeNames)
    assignStreet(current.addressLine1En, streetEn, 'addressLine1En', patch)
    assignStreet(current.addressLine1Ja, streetJa, 'addressLine1Ja', patch)
    assignStreet(current.addressLine1En, streetJa, 'addressLine1En', patch)
    assignStreet(current.addressLine1Ja, streetEn, 'addressLine1Ja', patch)

    if (!current.mapLatitude.trim() && !current.mapLongitude.trim() && usablePin(source)) {
        patch.mapLatitude = String(source.latitude)
        patch.mapLongitude = String(source.longitude)
    }

    return patch
}

const SINGLE_FIELDS = [
    'nameEn',
    'nameJa',
    'postalCode',
    'prefectureEn',
    'prefectureJa',
    'addressLine1En',
    'addressLine1Ja'
] as const

/**
 * Drop patch keys the moderator filled while a lookup was in flight.
 * City is one value, and the pin is one value, so a later edit to either side removes both keys.
 */
export function withoutFilledFields(
    current: FacilityMapsFillTarget,
    patch: Partial<FacilityMapsFillTarget>
): Partial<FacilityMapsFillTarget> {
    const next: Partial<FacilityMapsFillTarget> = {}

    for (const key of SINGLE_FIELDS) {
        const value = patch[key]
        if (value !== undefined && current[key].trim() === '') {
            next[key] = value
        }
    }

    if (!cityIsSet(current)) {
        if (patch.cityId !== undefined) next.cityId = patch.cityId
        if (patch.cityEn !== undefined) next.cityEn = patch.cityEn
        if (patch.cityJa !== undefined) next.cityJa = patch.cityJa
    }

    if (current.mapLatitude.trim() === '' && current.mapLongitude.trim() === '') {
        if (patch.mapLatitude !== undefined) next.mapLatitude = patch.mapLatitude
        if (patch.mapLongitude !== undefined) next.mapLongitude = patch.mapLongitude
    }

    return next
}

/**
 * Pick the official municipality for a Places city when exactly one row matches.
 * With no match the Places spelling is dropped, and the moderator picks the city from the list.
 */
export function officialCityPatch(
    current: FacilityMapsFillTarget,
    patch: Partial<FacilityMapsFillTarget>,
    cities: readonly CityOption[]
): Partial<FacilityMapsFillTarget> {
    if (cityIsSet(current) || (!patch.cityEn && !patch.cityJa)) {
        return patch
    }

    const prefectureEn = patch.prefectureEn ?? current.prefectureEn
    const match = matchOfficialCity(cities, prefectureEn, patch.cityEn, patch.cityJa)
    if (!match) {
        return withoutCity(patch)
    }

    return {
        ...patch,
        cityId: match.id,
        cityEn: match.nameEn,
        cityJa: match.nameJa
    }
}

/** The patch without its city, for when the official list cannot confirm one. */
export function withoutCity(patch: Partial<FacilityMapsFillTarget>): Partial<FacilityMapsFillTarget> {
    const rest = { ...patch }
    delete rest.cityId
    delete rest.cityEn
    delete rest.cityJa
    return rest
}

/** The form fields Fill from Maps can write, in form order. Prefecture, city, and pin are one field each. */
export const MAPS_FILL_FIELDS = [
    'nameEn',
    'nameJa',
    'postalCode',
    'prefecture',
    'city',
    'addressLine1En',
    'addressLine1Ja',
    'pin'
] as const

export type MapsFillField = typeof MAPS_FILL_FIELDS[number]

const MAPS_FILL_FIELD_KEYS: Record<MapsFillField, readonly (keyof FacilityMapsFillTarget)[]> = {
    nameEn: ['nameEn'],
    nameJa: ['nameJa'],
    postalCode: ['postalCode'],
    prefecture: ['prefectureEn', 'prefectureJa'],
    city: ['cityId'],
    addressLine1En: ['addressLine1En'],
    addressLine1Ja: ['addressLine1Ja'],
    pin: ['mapLatitude', 'mapLongitude']
}

/** The form fields a patch fills, in form order, so the moderator is told which ones to check. */
export function mapsFilledFields(patch: Partial<FacilityMapsFillTarget>): MapsFillField[] {
    return MAPS_FILL_FIELDS.filter(field => MAPS_FILL_FIELD_KEYS[field].some(key => patch[key] !== undefined))
}

/**
 * The filled fields that still hold the value Maps wrote. A field the moderator has since
 * changed is no longer highlighted, because it is now their answer.
 */
export function mapsFilledFieldsUnchanged(
    filled: Partial<FacilityMapsFillTarget>,
    current: FacilityMapsFillTarget
): MapsFillField[] {
    return mapsFilledFields(filled).filter(field =>
        MAPS_FILL_FIELD_KEYS[field].every(key => filled[key] === undefined || filled[key] === current[key]))
}

const COUNTRY_NAMES = ['Japan', '日本']

/**
 * A Places street line without the place names that have their own fields: the city,
 * the prefecture, the country, and a postal code. Null when nothing is left.
 */
export function streetOnly(street: string | null, placeNames: readonly (string | null | undefined)[]): string | null {
    const names = placeNames
        .map(name => name?.trim() ?? '')
        .filter(name => name.length > 0)
        .sort((left, right) => right.length - left.length)

    let text = (street ?? '').replace(/〒?\s*(?<!\d)\d{3}-?\d{4}(?!\d)/g, ' ')
    // The country goes only as a whole part, so 日本橋 and a "Japan ..." building name stay.
    for (const country of COUNTRY_NAMES) {
        text = text.replace(new RegExp(`(^|[\\s,、])${country}(?=\\s*(?:$|[,、]))`, 'gi'), '$1')
    }
    // Japanese names keep 区, 市, or 都, so they are removed wherever they appear: 港区芝公園 is 芝公園.
    for (const name of names.filter(placeName => JAPANESE_SCRIPT.test(placeName))) {
        text = text.split(name).join(' ')
    }
    // An English name goes only when it is a whole part: "Nakano" in "1-2-3 Nakano" is the town, not the city.
    const englishNames = names.filter(name => !JAPANESE_SCRIPT.test(name)).map(name => name.toLowerCase())
    const parts = text
        .split(/[,、]/)
        .map(part => part.replace(/\s+/g, ' ').trim())
        .filter(part => part.length > 0 && !englishNames.includes(part.toLowerCase()))
    const cleaned = parts.join(', ')
    return cleaned || null
}

/** Format a Japanese postal code as 123-4567, or null when it does not have seven digits. */
export function normalizePostalCode(value: string | null): string | null {
    if (value === null) {
        return null
    }
    const digits = value.replace(/\D/g, '')
    if (digits.length !== 7) {
        return null
    }
    return `${digits.slice(0, 3)}-${digits.slice(3)}`
}

function cityIsSet(current: FacilityMapsFillTarget): boolean {
    return Boolean(current.cityId.trim() || current.cityEn.trim() || current.cityJa.trim())
}

function assignScripted(
    current: string,
    incoming: string | null,
    key: 'nameEn' | 'nameJa' | 'cityEn' | 'cityJa',
    patch: Partial<FacilityMapsFillTarget>
) {
    const value = incoming?.trim() ?? ''
    if (!value || current.trim() || patch[key]) {
        return
    }
    const japanese = JAPANESE_SCRIPT.test(value)
    if ((key === 'nameJa' || key === 'cityJa') && japanese) {
        patch[key] = value
        return
    }
    if ((key === 'nameEn' || key === 'cityEn') && !japanese && /[A-Za-z]/.test(value)) {
        patch[key] = value
    }
}

function assignStreet(
    current: string,
    incoming: string | null,
    key: 'addressLine1En' | 'addressLine1Ja',
    patch: Partial<FacilityMapsFillTarget>
) {
    const value = incoming?.trim() ?? ''
    if (!value || current.trim() || patch[key]) {
        return
    }
    const japanese = JAPANESE_SCRIPT.test(value)
    if (key === 'addressLine1Ja' && (japanese || !/[A-Za-z]/.test(value))) {
        patch.addressLine1Ja = value
        return
    }
    if (key === 'addressLine1En' && !japanese) {
        patch.addressLine1En = value
    }
}

function officialPrefecture(value: string | null, names: readonly string[]): string | null {
    const text = value?.trim() ?? ''
    if (!text) {
        return null
    }
    if (names.includes(text)) {
        return text
    }
    return longestContained(text, names)
}

function longestContained(address: string, names: readonly string[]): string | null {
    const hits = names.filter(name => address.includes(name))
    hits.sort((left, right) => right.length - left.length)
    return hits[0] ?? null
}

function usablePin(source: MapsFillSource): source is MapsFillSource & { latitude: number, longitude: number } {
    const { latitude, longitude } = source
    if (latitude === null || longitude === null) {
        return false
    }
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        return false
    }
    return !(latitude === 0 && longitude === 0)
}
