import type { Facility } from '@findadoc/graphql'

/** How many directory facilities the "Add a doctor" form suggests at once. */
export const DIRECTORY_FACILITY_SUGGESTION_LIMIT = 8

/** The shortest text the form searches for. One character matches most of the directory. */
export const DIRECTORY_FACILITY_SEARCH_MIN_LENGTH = 2

/**
 * Folds width, case, accents, spaces, and punctuation, so a full-width `ｓａｋｕｒａ` with an ideographic space,
 * `Sakura-Clinic`, and `sakura clinic` compare the same.
 */
export function normalizeFacilitySearchText(value: string | null | undefined): string {
    return (value ?? '')
        .normalize('NFKC')
        .normalize('NFKD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^\p{Letter}\p{Number}]+/gu, '')
}

/**
 * Directory facilities whose English or Japanese name contains the text, names that start
 * with it first. Runs on the directory the browser already holds, so typing sends no request.
 */
export function matchDirectoryFacilities(
    facilities: readonly Facility[],
    text: string,
    limit = DIRECTORY_FACILITY_SUGGESTION_LIMIT
): Facility[] {
    const needle = normalizeFacilitySearchText(text)
    if (needle.length < DIRECTORY_FACILITY_SEARCH_MIN_LENGTH) return []

    const starts: Facility[] = []
    const contains: Facility[] = []
    for (const facility of facilities) {
        const names = [normalizeFacilitySearchText(facility.nameEn), normalizeFacilitySearchText(facility.nameJa)]
        if (names.some(name => name.startsWith(needle))) {
            starts.push(facility)
        } else if (names.some(name => name.includes(needle))) {
            contains.push(facility)
        }
        if (starts.length >= limit) break
    }
    return [...starts, ...contains].slice(0, limit)
}
