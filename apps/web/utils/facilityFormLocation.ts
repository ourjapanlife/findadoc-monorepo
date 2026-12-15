import { pairedPrefectureJa } from '@findadoc/web-base/stores/locationsStore'
import { listPrefectureJapanEn } from '@findadoc/web-base/utils/prefectureNames'
import type { CityOption } from '@findadoc/web-base/utils/cityOptions'
import { validateCityEn, validateCityJa } from '@findadoc/web-base/utils/formValidations'

export type FacilityCityFields = {
    cityId: string
    cityEn: string
    cityJa: string
}

type PrefecturePair = {
    prefectureEn: string
    prefectureJa: string
}

/** The address a saved facility already has, so clearing a pick can bring its city back. */
export type SavedFacilityAddress = Partial<PrefecturePair & {
    cityId: string | null
    cityEn: string | null
    cityJa: string | null
}>

export type PrefectureOption = {
    value: string
    label: string
}

/** One option per prefecture, labelled in both languages: `Tokyo · 東京都`. */
export const PREFECTURE_OPTIONS: readonly PrefectureOption[] = listPrefectureJapanEn.map(prefectureEn => ({
    value: prefectureEn,
    label: `${prefectureEn} · ${pairedPrefectureJa(prefectureEn)}`
}))

/** The option a stored English prefecture selects, matched without case. Empty when none matches. */
export function prefectureOptionValue(prefectureEn: string): string {
    const key = prefectureEn.trim().toLowerCase()
    return PREFECTURE_OPTIONS.find(option => option.value.toLowerCase() === key)?.value ?? ''
}

/** Both prefecture names for one pick, so the English and Japanese values cannot disagree. */
export function prefecturePair(prefectureEn: string): PrefecturePair {
    const prefectureJa = pairedPrefectureJa(prefectureEn)
    return prefectureJa ? { prefectureEn, prefectureJa } : { prefectureEn: '', prefectureJa: '' }
}

/**
 * The city fields after the moderator picks a city, or clears it. A cleared city on a saved
 * facility goes back to its saved city, official row included, while the prefecture is unchanged,
 * so clearing a pick never loses data the facility already had.
 */
export function cityAfterPick(
    city: CityOption | null,
    current: PrefecturePair,
    saved: SavedFacilityAddress | null = null
): FacilityCityFields {
    if (city) {
        return { cityId: city.id, cityEn: city.nameEn, cityJa: city.nameJa }
    }

    const samePrefecture = saved !== null
      && current.prefectureEn.trim().toLowerCase() === (saved.prefectureEn ?? '').trim().toLowerCase()
      && current.prefectureJa.trim() === (saved.prefectureJa ?? '').trim()
    return {
        cityId: samePrefecture ? saved.cityId ?? '' : '',
        cityEn: samePrefecture ? saved.cityEn ?? '' : '',
        cityJa: samePrefecture ? saved.cityJa ?? '' : ''
    }
}

/**
 * A city stored as text with no official row: a legacy value from before the city list.
 * It shows as a warning that asks for a pick. It does not block Update.
 */
export function hasUnverifiedCity(fields: FacilityCityFields): boolean {
    return fields.cityId.trim() === '' && (fields.cityEn.trim() !== '' || fields.cityJa.trim() !== '')
}

/**
 * Whether the city needs a pick. Only a legacy city whose two saved names still pass the
 * address checks may stay as it is; anything else would block Update with no field to explain it.
 */
export function cityPickRequired(fields: FacilityCityFields): boolean {
    return !hasUnverifiedCity(fields) || !validateCityEn(fields.cityEn) || !validateCityJa(fields.cityJa)
}

/** The legacy city as one label, `Minato City / 港区`, or the one name that is set. */
export function unverifiedCityLabel(fields: FacilityCityFields): string {
    return [fields.cityEn.trim(), fields.cityJa.trim()].filter(Boolean).join(' / ')
}
