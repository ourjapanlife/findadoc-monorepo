import { SubmissionKind, type Submission } from '@findadoc/graphql'

/**
 * The facilities the moderation form starts the submitted professional linked to.
 *
 * The professional draft's own list wins. When it lists none, a listing's `facilityId`
 * is linked: the facility the submitter picked, or the one an earlier approval used before
 * the listing was reopened. Saving the form then keeps it, so re-approval reuses that
 * facility instead of creating a second one.
 *
 * `currentIds` is the form's list before a refill, or null on the first load. The form refills
 * itself while the moderator searches: a facility they unlinked must not come back then, and one
 * that is still linked stays linked even when its record did not load and the picker shows none.
 */
export function initialSubmissionFacilityIds(
    submission: Submission | undefined,
    currentIds: readonly string[] | null
): string[] {
    const draftIds = submission?.healthcareProfessionals?.[0]?.facilityIds ?? []
    if (draftIds.length > 0) return [...draftIds]
    const facilityId = submission?.facilityId
    const stillLinked = currentIds === null || (facilityId ? currentIds.includes(facilityId) : false)
    if (stillLinked && submission?.kind === SubmissionKind.Listing && submission.facilityId) return [submission.facilityId]
    return []
}

/**
 * The new-facility name the form saves. A linked facility replaces creating one, and the
 * form says so, so the hidden new-facility name is not saved: approval would never use it.
 * The typed name stays in the form if the moderator unlinks the facility again.
 */
/**
 * The new-facility name to put back in the form after a save. With a facility linked, the save
 * sent no name and the form refills from the saved submission, so the typed name would be lost
 * if the moderator unlinks the facility afterwards. Null means keep what the refill loaded.
 */
export function hiddenFacilityNamesToKeep(
    typed: { nameEn: string, nameJa: string },
    hasLinkedFacility: boolean
): { nameEn: string, nameJa: string } | null {
    return hasLinkedFacility ? { nameEn: typed.nameEn, nameJa: typed.nameJa } : null
}

export function submissionNewFacilityNames(
    fields: { nameEn: string, nameJa: string },
    hasLinkedFacility: boolean
): { nameEn: string, nameJa: string } {
    return hasLinkedFacility ? { nameEn: '', nameJa: '' } : { nameEn: fields.nameEn, nameJa: fields.nameJa }
}
