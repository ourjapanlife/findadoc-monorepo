import { FacilityVerificationStatus } from '@findadoc/graphql'
import { validateOnlineClinicWebsite } from '@findadoc/web-base/utils/formValidations'

/** What a moderator can choose. UNVERIFIED_LOCATION is not a choice: it means the facility has no city. */
export type FacilityVerificationChoice = FacilityVerificationStatus.Unverified | FacilityVerificationStatus.Confirmed

/** The form's choice for a stored status. Anything but CONFIRMED starts as unverified. */
export function facilityVerificationChoice(
    status: FacilityVerificationStatus | null | undefined
): FacilityVerificationChoice {
    return status === FacilityVerificationStatus.Confirmed
        ? FacilityVerificationStatus.Confirmed
        : FacilityVerificationStatus.Unverified
}

/**
 * Whether the form can offer confirmed, as the API checks it. An in-person facility needs a city.
 * An online facility needs its https website, where the moderator checks that it is run from
 * Japan and sees patients in Japan.
 */
export function canConfirmFacility(location: { online: boolean, cityId: string, website?: string }): boolean {
    return location.online
        ? validateOnlineClinicWebsite(location.website ?? '')
        : location.cityId.trim() !== ''
}

/**
 * The status to send on update, or undefined to leave it to the API.
 *
 * An in-person facility with no city stays UNVERIFIED_LOCATION, and the API refuses CONFIRMED
 * without one, so nothing is sent then. The choice is sent when it differs from the saved status,
 * and also when the city or the facility kind changed: the API resets the status then unless one
 * is sent, and the moderator saving the form has just chosen it. An online facility has no city;
 * the API stores its unverified choice as UNVERIFIED_LOCATION.
 */
export function changedVerificationStatus(
    choice: FacilityVerificationChoice,
    location: { online: boolean, cityId: string },
    original: { verificationStatus?: FacilityVerificationStatus | null, cityId?: string | null, online?: boolean | null }
): FacilityVerificationChoice | undefined {
    const kindChanged = location.online !== (original.online === true)

    if (location.online) {
        const changed = choice !== facilityVerificationChoice(original.verificationStatus)
        return changed || kindChanged ? choice : undefined
    }

    const nextCityId = location.cityId.trim()
    if (!nextCityId) {
        return undefined
    }

    const cityChanged = nextCityId !== (original.cityId ?? '')
    return choice !== original.verificationStatus || cityChanged || kindChanged ? choice : undefined
}
