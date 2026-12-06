import { stableStringify } from '~/utils/stableStringify'

/**
 * A snapshot of a form section without its link list, to compare against later. Linking a record
 * changes only the link list, so that key is left out.
 */
export function sectionSnapshotWithoutLinks<T extends object>(fields: T, linkKey: keyof T): string {
    return stableStringify(Object.fromEntries(Object.entries(fields).filter(([key]) => key !== linkKey)))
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
