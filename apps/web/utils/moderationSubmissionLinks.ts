import { stableStringify } from '@findadoc/web-base/utils/stableStringify'

/** The facility section keys that linking a clinic changes by itself: only the link list. */
export const FACILITY_LINK_KEYS = ['healthcareProfessionalIds'] as const

/**
 * The facility section keys ignored when the moderator links the clinic the Maps link matched.
 * The Maps URL found that match, so it is not a new-clinic detail the link would hide.
 */
export const FACILITY_MATCH_LINK_KEYS = ['healthcareProfessionalIds', 'googlemapsURL'] as const

/** A snapshot of a form section without the given keys, to compare against later. */
export function sectionSnapshotWithout<T extends object>(fields: T, ignoredKeys: readonly (keyof T)[]): string {
    return stableStringify(Object.fromEntries(Object.entries(fields)
        .filter(([key]) => !ignoredKeys.some(ignoredKey => ignoredKey === key))))
}

/**
 * Whether linking the first record should ask first. Linking hides the new-record section, and
 * approval then uses the linked record, so edits typed into that section would no longer count.
 * It asks only when the section changed since it was loaded or last saved.
 */
export function linkNeedsConfirmation(
    linkedBefore: number,
    linkedAfter: number,
    currentSnapshot: string,
    cleanSnapshot: string | null
): boolean {
    if (linkedBefore > 0 || linkedAfter === 0) {
        return false
    }
    return cleanSnapshot !== null && currentSnapshot !== cleanSnapshot
}
