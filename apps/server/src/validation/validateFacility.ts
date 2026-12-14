import * as gqlTypes from '@findadoc/graphql'
import { ErrorCode, Result } from '../result.js'
import { hasUsableMapPin } from '@findadoc/utils'
import { hasScriptTags, isValidEmail, isValidWebsite } from '../../utils/stringUtils.js'
import { isStorablePhone } from './validatePhone.js'
import { resolvePrefectureKey } from '../../utils/japanesePrefectures.js'
import { LIST_QUERY_MAX } from '../search/listQuery.js'
import { isPublishedLocale } from '../languages/publishedLocales.js'
import {
    ADDITIONAL_INFO_MAX_LENGTH,
    careServicesProblem,
    cleanAdditionalInfo,
    fitsFieldLimit,
    openingHoursProblem,
    paymentOptionsProblem
} from '@findadoc/utils'

/** A Places id token, as Google writes it. 256 characters is far above any real id. */
const GOOGLE_PLACE_ID = /^[A-Za-z0-9_-]{8,256}$/

/** The trimmed id when it looks like a Places id, else null. */
export function googlePlaceIdOrNull(value: string | null | undefined): string | null {
    const trimmed = (value ?? '').trim()
    return GOOGLE_PLACE_ID.test(trimmed) ? trimmed : null
}

/** An empty value means "none"; anything else has to look like a Places id. */
export function validateGooglePlaceId(
    value: string | null | undefined,
    validationResults: Result<unknown>,
    field = 'googlePlaceId'
) {
    const trimmed = (value ?? '').trim()
    if (trimmed && !googlePlaceIdOrNull(trimmed)) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field,
            errorCode: ErrorCode.INVALID_INPUT,
            httpStatus: 400
        })
    }
}

// Used for v4 uuid
export const UUID_REGEX =
    /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/

/** Refuses any id that is not a UUID, the empty string included, before it reaches a uuid column. */
export function validateIdInput(id: string): Result<unknown> {
    if (typeof id === 'string' && UUID_REGEX.test(id)) {
        return { data: undefined, hasErrors: false, errors: [] }
    }

    return {
        data: undefined,
        hasErrors: true,
        errors: [{ field: 'id', errorCode: ErrorCode.INVALID_ID, httpStatus: 400 }]
    }
}

/**
 * Validates search input to prevent overly long text filters or extreme limit values.
 */
export function validateFacilitiesSearchInput(searchInput: gqlTypes.FacilitySearchFilters): Result<unknown> {
    const validationResults: Result<unknown> = {
        data: [],
        hasErrors: false,
        errors: []
    }

    if (searchInput.nameEn && searchInput.nameEn.length > 128) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'nameEn',
            errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
            httpStatus: 400
        })
    }

    if (searchInput.nameJa && searchInput.nameJa.length > 128) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'nameJa',
            errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
            httpStatus: 400
        })
    }

    if (searchInput.query && searchInput.query.length > LIST_QUERY_MAX) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'query',
            errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
            httpStatus: 400
        })
    }

    if (searchInput.prefecture && !resolvePrefectureKey(searchInput.prefecture)) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'prefecture',
            errorCode: ErrorCode.INVALID_INPUT,
            httpStatus: 400
        })
    }

    if (searchInput.healthcareProfessionalName && searchInput.healthcareProfessionalName.length > LIST_QUERY_MAX) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'healthcareProfessionalName',
            errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
            httpStatus: 400
        })
    }

    validatePageRange(searchInput, validationResults)

    return validationResults
}

/** The most rows a facility page may skip. Matches the professional search. */
const FACILITY_OFFSET_MAX = 100000

/** limit is 0 to 1000 and offset is 0 to FACILITY_OFFSET_MAX, so Postgres never sees a negative one. */
function validatePageRange(
    searchInput: Pick<gqlTypes.FacilitySearchFilters, 'limit' | 'offset'>,
    validationResults: Result<unknown>
): void {
    const ranges = [
        { field: 'limit', value: searchInput.limit, max: 1000 },
        { field: 'offset', value: searchInput.offset, max: FACILITY_OFFSET_MAX }
    ]
    for (const { field, value, max } of ranges) {
        if (value === undefined || value === null) {
            continue
        }
        if (value > max) {
            validationResults.hasErrors = true
            validationResults.errors?.push({ field, errorCode: ErrorCode.MAX_LIMIT, httpStatus: 400 })
        }
        if (value < 0) {
            validationResults.hasErrors = true
            validationResults.errors?.push({ field, errorCode: ErrorCode.MIN_LIMIT, httpStatus: 400 })
        }
    }
}

const SUPPORTED_LANGUAGE_MAX = 16

/**
 * Facility languages are optional. A value must be on the published allowlist.
 * An empty list is a facility that does not advertise a language of its own.
 */
export function validateSupportedLanguages(
    languages: gqlTypes.Locale[] | null | undefined,
    validationResults: Result<unknown>
): void {
    if (!languages) {
        return
    }

    if (languages.length > SUPPORTED_LANGUAGE_MAX) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'supportedLanguages',
            errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
            httpStatus: 400
        })
        return
    }

    if (languages.some(language => !isPublishedLocale(language))) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'supportedLanguages',
            errorCode: ErrorCode.INVALID_INPUT,
            httpStatus: 400
        })
    }
}

/**
 * Payment is optional. Each type appears once, and each brand is on the controlled list
 * for its type. Null or an empty list clears the answer back to unknown.
 */
export function validatePaymentOptions(
    options: readonly gqlTypes.PaymentOptionsInput[] | null | undefined,
    validationResults: Result<unknown>,
    field = 'paymentOptions'
): void {
    if (!options) {
        return
    }

    const problem = paymentOptionsProblem(options)

    if (problem) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field,
            errorCode: problem === 'too_many' ? ErrorCode.INVALID_LENGTH_TOO_LONG : ErrorCode.INVALID_INPUT,
            httpStatus: 400
        })
    }
}

/**
 * Care services are optional. Each value is on the controlled list and appears once. Null or an
 * empty list clears the answer back to unknown.
 */
export function validateCareServices(
    services: readonly gqlTypes.CareService[] | null | undefined,
    validationResults: Result<unknown>,
    field = 'careServices'
): void {
    if (!services) {
        return
    }

    const problem = careServicesProblem(services)

    if (problem) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field,
            errorCode: problem === 'too_many' ? ErrorCode.INVALID_LENGTH_TOO_LONG : ErrorCode.INVALID_INPUT,
            httpStatus: 400
        })
    }
}

export interface UpdateFacilityValidationOptions {
    /**
     * The caller checks a phone that does not parse against the stored value with
     * `isAcceptedUpdatePhone`, on the row it has locked. A stored phone read before the lock can be
     * stale, so this validator does not judge an unparseable phone in that case.
     */
    legacyPhoneCheckedUnderLock?: boolean
    /** The same for a website that is not https: the caller checks it with `isAcceptedUpdateWebsite`. */
    legacyWebsiteCheckedUnderLock?: boolean
}

const JAPANESE_INSURANCE_SOURCE_MAX = 500

/**
 * Japanese public insurance on a facility. The source is an optional note:
 * a link, or a call to the clinic. Unknown is null with no source.
 */
export function validateJapaneseInsurance(
    input: { japaneseInsurance?: gqlTypes.JapaneseInsurance | null, japaneseInsuranceSource?: string | null },
    validationResults: Result<unknown>
): void {
    const valueSent = input.japaneseInsurance !== undefined
    const sourceSent = input.japaneseInsuranceSource !== undefined

    if (!valueSent && !sourceSent) {
        return
    }

    const source = input.japaneseInsuranceSource?.trim() ?? ''

    if (!input.japaneseInsurance) {
        if (source || !valueSent) {
            validationResults.hasErrors = true
            validationResults.errors?.push({
                field: 'japaneseInsurance',
                errorCode: ErrorCode.REQUIRED,
                httpStatus: 400
            })
        }
        return
    }

    if (source.length > JAPANESE_INSURANCE_SOURCE_MAX) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'japaneseInsuranceSource',
            errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
            httpStatus: 400
        })
    }
}

/**
 * Opening hours are optional. Times are HH:MM in Japan time, a block closes after it
 * opens, and blocks on one day do not overlap. Null or an empty list clears them to unknown.
 */
export function validateOpeningHours(
    blocks: readonly gqlTypes.OpeningHoursInput[] | null | undefined,
    validationResults: Result<unknown>
): void {
    if (!blocks) {
        return
    }

    const problem = openingHoursProblem(blocks)

    if (problem) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'openingHours',
            errorCode: problem === 'too_many' ? ErrorCode.INVALID_LENGTH_TOO_LONG : ErrorCode.INVALID_OPENING_HOURS,
            httpStatus: 400
        })
    }
}

/**
 * The visitor note is written by a moderator in English and Japanese, so every reader
 * gets one: Japanese readers the Japanese note, everyone else the English one. Both or neither,
 * and both fields are sent together. Omitting both leaves the stored note alone.
 */
export function validateAdditionalInfo(
    input: { additionalInfoEn?: string | null, additionalInfoJa?: string | null },
    validationResults: Result<unknown>
): void {
    const englishSent = input.additionalInfoEn !== undefined
    const japaneseSent = input.additionalInfoJa !== undefined

    if (!englishSent && !japaneseSent) {
        return
    }
    // Both fields travel together, so one field alone cannot clear or keep the other's text.
    if (englishSent !== japaneseSent) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: englishSent ? 'additionalInfoJa' : 'additionalInfoEn',
            errorCode: ErrorCode.ADDITIONAL_INFO_BOTH_LANGUAGES,
            httpStatus: 400
        })
        return
    }

    const notes = { additionalInfoEn: input.additionalInfoEn, additionalInfoJa: input.additionalInfoJa }

    for (const [field, value] of Object.entries(notes)) {
        const text = cleanAdditionalInfo(value)

        if (text !== null && text.length > ADDITIONAL_INFO_MAX_LENGTH) {
            validationResults.hasErrors = true
            validationResults.errors?.push({ field, errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG, httpStatus: 400 })
        }
        if (text !== null && hasScriptTags(text)) {
            validationResults.hasErrors = true
            validationResults.errors?.push({ field, errorCode: ErrorCode.INVALID_INPUT, httpStatus: 400 })
        }
    }

    const hasEnglish = cleanAdditionalInfo(input.additionalInfoEn) !== null
    const hasJapanese = cleanAdditionalInfo(input.additionalInfoJa) !== null

    if (hasEnglish !== hasJapanese) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: hasEnglish ? 'additionalInfoJa' : 'additionalInfoEn',
            errorCode: ErrorCode.ADDITIONAL_INFO_BOTH_LANGUAGES,
            httpStatus: 400
        })
    }
}

/**
 * Checks a facility name as it will be stored, without the spaces around it.
 * A name that is blank after trimming is REQUIRED: on create always, on update when the edit sends it.
 */
function validateFacilityName(
    field: 'nameEn' | 'nameJa',
    value: string | null | undefined,
    required: boolean,
    validationResults: Result<unknown>
) {
    if (value === undefined && !required) {
        return
    }
    const trimmed = (value ?? '').trim()

    if (!trimmed) {
        validationResults.hasErrors = true
        validationResults.errors?.push({ field, errorCode: ErrorCode.REQUIRED, httpStatus: 400 })
    } else if (trimmed.length > 128) {
        validationResults.hasErrors = true
        validationResults.errors?.push({ field, errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG, httpStatus: 400 })
    }
}

/**
 * Validates the input for updating a facility.
 */
export function validateUpdateFacilityInput(
    input: Partial<gqlTypes.UpdateFacilityInput>,
    options: UpdateFacilityValidationOptions = {}
): Result<unknown> {
    const validationResults: Result<unknown> = {
        data: undefined,
        hasErrors: false,
        errors: []
    }

    validateFacilityName('nameEn', input.nameEn, false, validationResults)
    validateFacilityName('nameJa', input.nameJa, false, validationResults)

    if (input.contact) {
        const contactValidationResults = validateContactInput(input.contact, {
            legacyPhoneCheckedUnderLock: options.legacyPhoneCheckedUnderLock === true,
            legacyWebsiteCheckedUnderLock: options.legacyWebsiteCheckedUnderLock === true
        })

        if (contactValidationResults.hasErrors) {
            validationResults.hasErrors = true
            validationResults.errors?.push(...contactValidationResults.errors as [])
        }
    }

    // Switching off online requires a real map pin and Maps URL in this update.
    if (input.online === false) {
        pushRequiredMapErrors(input, validationResults)
        if (!(input.contact?.googleMapsUrl ?? '').trim()) {
            validationResults.hasErrors = true
            validationResults.errors?.push({
                field: 'contact.googleMapsUrl',
                errorCode: ErrorCode.REQUIRED,
                httpStatus: 400
            })
        }
        if (!input.contact?.address) {
            validationResults.hasErrors = true
            validationResults.errors?.push({
                field: 'contact.address',
                errorCode: ErrorCode.REQUIRED,
                httpStatus: 400
            })
        }
    }

    validateSupportedLanguages(input.supportedLanguages, validationResults)
    validateGooglePlaceId(input.googlePlaceId, validationResults)
    validateJapaneseInsurance(input, validationResults)
    validatePaymentOptions(input.paymentOptions, validationResults)
    validateCareServices(input.careServices, validationResults)
    validateOpeningHours(input.openingHours, validationResults)
    validateAdditionalInfo(input, validationResults)

    return validationResults
}

/**
 * Validates the input for creating a facility, ensuring required fields are present and valid.
 */
export function validateCreateFacilityInput(input: gqlTypes.CreateFacilityInput): Result<unknown> {
    const validationResults: Result<unknown> = {
        data: undefined,
        hasErrors: false,
        errors: []
    }

    validateFacilityName('nameEn', input.nameEn, true, validationResults)
    validateFacilityName('nameJa', input.nameJa, true, validationResults)

    if (input.contact) {
        const contactValidationResults = validateContactInput(input.contact)

        if (contactValidationResults.hasErrors) {
            validationResults.hasErrors = true
            validationResults.errors?.push(...contactValidationResults.errors as [])
        }
    }

    // Online is opt-in. Only when true may address, Maps URL, and map pin be omitted.
    if (input.online !== true) {
        if (!input.contact?.address) {
            validationResults.hasErrors = true
            validationResults.errors?.push({
                field: 'contact.address',
                errorCode: ErrorCode.REQUIRED,
                httpStatus: 400
            })
        }
        if (!(input.contact?.googleMapsUrl ?? '').trim()) {
            validationResults.hasErrors = true
            validationResults.errors?.push({
                field: 'contact.googleMapsUrl',
                errorCode: ErrorCode.REQUIRED,
                httpStatus: 400
            })
        }
        pushRequiredMapErrors(input, validationResults)
    }

    validateSupportedLanguages(input.supportedLanguages, validationResults)
    validateGooglePlaceId(input.googlePlaceId, validationResults)
    validateJapaneseInsurance(input, validationResults)
    validatePaymentOptions(input.paymentOptions, validationResults)
    validateCareServices(input.careServices, validationResults)
    validateOpeningHours(input.openingHours, validationResults)
    validateAdditionalInfo(input, validationResults)

    return validationResults
}

/**
 * A normal facility needs a real map pin. Null/omitted or the old 0/0 sentinel are not enough.
 */
function pushRequiredMapErrors(
    input: {
        mapLatitude?: number | null
        mapLongitude?: number | null
    },
    validationResults: Result<unknown>
): void {
    if (!hasUsableMapPin(input.mapLatitude, input.mapLongitude)) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'mapLatitude',
            errorCode: ErrorCode.REQUIRED,
            httpStatus: 400
        })
        validationResults.errors?.push({
            field: 'mapLongitude',
            errorCode: ErrorCode.REQUIRED,
            httpStatus: 400
        })
    }
}

// One rule for the API and the search map (@findadoc/utils).
export { hasUsableMapPin }

export function validateContactInput(
    contactInput: gqlTypes.ContactInput | gqlTypes.Contact,
    options: UpdateFacilityValidationOptions = {}
): Result<unknown> {
    const legacyPhoneCheckedUnderLock = options.legacyPhoneCheckedUnderLock === true
    const legacyWebsiteCheckedUnderLock = options.legacyWebsiteCheckedUnderLock === true
    const validationResults: Result<unknown> = {
        data: undefined,
        hasErrors: false,
        errors: []
    }

    if (!contactInput) {
        return validationResults
    }

    if (contactInput.email && (!isValidEmail(contactInput.email) || contactInput.email.length > 128)) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'email',
            errorCode: ErrorCode.INVALID_EMAIL,
            httpStatus: 400
        })
    }

    if (contactInput.phone && !legacyPhoneCheckedUnderLock && !isStorablePhone(contactInput.phone)) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'phone',
            errorCode: ErrorCode.INVALID_PHONE_NUMBER,
            httpStatus: 400
        })
    }

    if (contactInput.website && !legacyWebsiteCheckedUnderLock && !isValidWebsite(contactInput.website)) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'website',
            errorCode: ErrorCode.INVALID_WEBSITE,
            httpStatus: 400
        })
    }

    if (contactInput.address) {
        const addressValidationResults = validateAddressInput(contactInput.address)

        if (addressValidationResults.hasErrors) {
            validationResults.hasErrors = true
            validationResults.errors?.push(...addressValidationResults.errors as [])
        }
    }

    return validationResults
}

export function validateAddressInput(input: gqlTypes.PhysicalAddress): Result<unknown> {
    const validationResults: Result<unknown> = {
        data: undefined,
        hasErrors: false,
        errors: []
    }

    if (input.addressLine1En && !fitsFieldLimit('addressLine', input.addressLine1En)) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'addressLine1En',
            errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
            httpStatus: 400
        })
    }

    if (input.addressLine2En && !fitsFieldLimit('addressLine', input.addressLine2En)) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'addressLine2En',
            errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
            httpStatus: 400
        })
    }

    if (input.addressLine1Ja && !fitsFieldLimit('addressLine', input.addressLine1Ja)) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'addressLine1Ja',
            errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
            httpStatus: 400
        })
    }

    if (input.addressLine2Ja && !fitsFieldLimit('addressLine', input.addressLine2Ja)) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'addressLine2Ja',
            errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
            httpStatus: 400
        })
    }

    if (input.cityEn && !fitsFieldLimit('city', input.cityEn)) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'cityEn',
            errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
            httpStatus: 400
        })
    }

    if (input.cityJa && !fitsFieldLimit('city', input.cityJa)) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'cityJa',
            errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
            httpStatus: 400
        })
    }

    if (input.postalCode && !fitsFieldLimit('postalCode', input.postalCode)) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'postalCode',
            errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
            httpStatus: 400
        })
    }

    if (input.prefectureEn && !fitsFieldLimit('prefecture', input.prefectureEn)) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'prefectureEn',
            errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
            httpStatus: 400
        })
    }

    if (input.prefectureJa && !fitsFieldLimit('prefecture', input.prefectureJa)) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'prefectureJa',
            errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
            httpStatus: 400
        })
    }

    return validationResults
}
