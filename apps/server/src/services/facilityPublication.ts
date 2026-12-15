import { ErrorCode, Result } from '../result.js'
import { FacilityVerificationStatus } from '@findadoc/graphql'
import { isValidWebsite } from '../../utils/stringUtils.js'

const CITY_RECORD_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** True when the value can be compared to cities.id without a database cast error. */
export function isCityRecordId(cityId: string): boolean {
    return CITY_RECORD_ID.test(cityId)
}

/**
 * Status to store when an update omits verificationStatus.
 * Resending the same city keeps the current status. A different city, including a
 * blank value, lets resolveFacilityPublication choose the status.
 */
export function verificationStatusForUpdate(
    currentCityId: string | null,
    currentStatus: FacilityVerificationStatus,
    cityId: string | null | undefined,
    verificationStatus: FacilityVerificationStatus | null | undefined
): FacilityVerificationStatus | null {
    if (verificationStatus !== undefined) {
        return verificationStatus ?? null
    }

    if (cityId === undefined) {
        return currentStatus
    }

    const nextCityId = cityId?.trim() ? cityId.trim() : null

    return sameCityRecord(nextCityId, currentCityId) ? currentStatus : null
}

function sameCityRecord(left: string | null, right: string | null): boolean {
    if (left === right) {
        return true
    }

    if (!left || !right || !isCityRecordId(left) || !isCityRecordId(right)) {
        return false
    }

    return left.toLowerCase() === right.toLowerCase()
}

export type FacilityPublication = {
    cityId: string | null
    verificationStatus: FacilityVerificationStatus
}

/**
 * A facility with no city stays unresolved. CONFIRMED requires a city we own.
 * The city id itself is checked against the cities table by the caller.
 */
export function resolveFacilityPublication(input: {
    cityId?: string | null
    verificationStatus?: FacilityVerificationStatus | null
}): Result<FacilityPublication> {
    const cityId = input.cityId?.trim() ? input.cityId.trim() : null
    const requested = input.verificationStatus ?? null

    if (!cityId) {
        if (requested === FacilityVerificationStatus.Confirmed) {
            return {
                data: { cityId: null, verificationStatus: FacilityVerificationStatus.UnverifiedLocation },
                hasErrors: true,
                errors: [{
                    field: 'cityId',
                    errorCode: ErrorCode.INVALID_INPUT,
                    httpStatus: 400
                }]
            }
        }

        return {
            data: { cityId: null, verificationStatus: FacilityVerificationStatus.UnverifiedLocation },
            hasErrors: false
        }
    }

    if (requested === FacilityVerificationStatus.UnverifiedLocation) {
        return {
            data: { cityId, verificationStatus: FacilityVerificationStatus.UnverifiedLocation },
            hasErrors: true,
            errors: [{
                field: 'verificationStatus',
                errorCode: ErrorCode.INVALID_INPUT,
                httpStatus: 400
            }]
        }
    }

    return {
        data: {
            cityId,
            verificationStatus: requested === FacilityVerificationStatus.Confirmed
                ? FacilityVerificationStatus.Confirmed
                : FacilityVerificationStatus.Unverified
        },
        hasErrors: false
    }
}

/**
 * Status for an online facility. It has no city, so it is UNVERIFIED_LOCATION until a moderator
 * confirms it. CONFIRMED needs an https website and both names: the moderator checked on that
 * website that the clinic is run from Japan and sees patients in Japan. An omitted status keeps
 * the current one for a facility that was already online and starts unverified for one that
 * becomes online. A kept CONFIRMED is checked again, so clearing the website is refused.
 */
export function resolveOnlineFacilityStatus(input: {
    requested: FacilityVerificationStatus | null | undefined
    currentStatus: FacilityVerificationStatus | null
    website: string | null | undefined
    nameEn: string | null | undefined
    nameJa: string | null | undefined
}): Result<FacilityVerificationStatus> {
    const status = (input.requested === undefined ? input.currentStatus : input.requested)
        === FacilityVerificationStatus.Confirmed
        ? FacilityVerificationStatus.Confirmed
        : FacilityVerificationStatus.UnverifiedLocation

    if (status !== FacilityVerificationStatus.Confirmed) {
        return { data: status, hasErrors: false }
    }

    const website = (input.website ?? '').trim()
    const errors: { field: string, errorCode: ErrorCode, httpStatus: number }[] = []

    if (website === '' || !isValidWebsite(website)) {
        errors.push({ field: 'contact.website', errorCode: ErrorCode.ONLINE_WEBSITE_REQUIRED, httpStatus: 400 })
    }
    for (const [field, name] of [['nameEn', input.nameEn], ['nameJa', input.nameJa]] as const) {
        if ((name ?? '').trim() === '') {
            errors.push({ field, errorCode: ErrorCode.REQUIRED, httpStatus: 400 })
        }
    }

    return errors.length > 0
        ? { data: FacilityVerificationStatus.UnverifiedLocation, hasErrors: true, errors }
        : { data: status, hasErrors: false }
}
