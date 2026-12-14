import * as gqlTypes from '@findadoc/graphql'
import { FIELD_LIMITS, fitsFieldLimit, validateGoogleMapsUrlInput } from '@findadoc/utils'
import { ErrorCode, Result } from '../result.js'
import { LIST_QUERY_MAX } from '../search/listQuery.js'
import { licenseColumnsForDegrees } from '../licenses/professionalLicense.js'
import { hasScriptTags, isInvalidName, isValidWebsite } from '../../utils/stringUtils.js'
import {
    UUID_REGEX,
    validateCareServices,
    validateContactInput,
    validateGooglePlaceId,
    validatePaymentOptions
} from './validateFacility.js'
import {
    validateNames,
    validateDegrees,
    validateGender,
    validateSpecialties,
    validateSpokenLanguages
} from './validationHealthcareProfessional.js'

/** A moderator may write a longer note than the public form allows. */
const MODERATOR_NOTES_MAX_LENGTH = 4096

export function validateIdInput(id: string): Result<unknown> {
    const validationResults: Result<unknown> = {
        data: undefined,
        hasErrors: false,
        errors: []
    }

    if (!id) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'id',
            errorCode: ErrorCode.INVALID_ID,
            httpStatus: 400
        })
        return validationResults
    }

    const okId = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/

    if (!okId.test(id) || id.length > 4096) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'id',
            errorCode: ErrorCode.INVALID_ID,
            httpStatus: 400
        })
    }

    return validationResults
}

function validateSubmissionOrderBy(
    filters: gqlTypes.SubmissionSearchFilters,
    validateSearchResults: Result<unknown>
): void {
    if (!filters.orderBy || filters.orderBy.length === 0) {
        return
    }
    
    const validOrderByFields = [
        'googleMapsUrl',
        'healthcareProfessionalName',
        'isUnderReview',
        'isApproved',
        'isRejected',
        'createdDate',
        'updatedDate'
    ]

    if (filters.orderBy?.some(order => order.fieldToOrder === 'id')) {
        validateSearchResults.hasErrors = true
        validateSearchResults.errors?.push({
            field: 'orderBy',
            errorCode: ErrorCode.ORDERBY_OPTION_INVALID,
            httpStatus: 400
        })
    }

    const invalidOrderByOption = filters.orderBy?.find(order => 
        !validOrderByFields.includes(order.fieldToOrder))

    if (invalidOrderByOption) {
        validateSearchResults.hasErrors = true
        validateSearchResults.errors?.push({
            field: 'orderBy',
            errorCode: ErrorCode.ORDERBY_OPTION_NOT_FOUND,
            httpStatus: 400
        })
    }

    if (filters.orderBy.length > 2) {
        validateSearchResults.hasErrors = true
        validateSearchResults.errors?.push({
            field: 'orderBy',
            errorCode: ErrorCode.ORDERBY_OPTION_MAX_LIMIT,
            httpStatus: 400
        })
    }

    if (filters.orderBy.length === 2 && 
        filters.orderBy[0].fieldToOrder === filters.orderBy[1].fieldToOrder) {
        validateSearchResults.hasErrors = true
        validateSearchResults.errors?.push({
            field: 'orderBy',
            errorCode: ErrorCode.ORDERBY_FIELD_SELECTED_TWICE,
            httpStatus: 400
        })
    }
}

function validateSubmissionSpokenLanguage(
    filters: gqlTypes.SubmissionSearchFilters,
    validateSearchResults: Result<unknown>
): void {
    if (!filters.spokenLanguages) {
        return
    }

    if (filters.spokenLanguages.length === 0) {
        validateSearchResults.hasErrors = true
        validateSearchResults.errors?.push({
            field: 'spokenLanguages',
            errorCode: ErrorCode.MISSING_INPUT,
            httpStatus: 400
        })
    }
    
    for (const lang of filters.spokenLanguages) {
        if (!Object.values(gqlTypes.Locale).includes(lang)) {
            validateSearchResults.hasErrors = true
            validateSearchResults.errors?.push({
                field: 'spokenLanguages',
                errorCode: ErrorCode.INVALID_LANGUAGE_INPUT,
                httpStatus: 400
            })
        }
    }
    
    const languageCodeOccurrences: { [key: string]: number } = {}

    for (const lang of filters.spokenLanguages) {
        if (languageCodeOccurrences[lang]) {     
            validateSearchResults.hasErrors = true
            validateSearchResults.errors?.push({
                field: 'spokenLanguages',
                errorCode: ErrorCode.INVALID_LANGUAGE_INPUT,
                httpStatus: 400
            })
            break
        } else {
            languageCodeOccurrences[lang] = 1
        }
    }
}

function validateSubmissionName(
    filters: gqlTypes.SubmissionSearchFilters,
    validateNameResults: Result<unknown>
): void {
    const name = filters.healthcareProfessionalName

    // Check if "healthcareProfessionalName" is provided in the search filters.
    // If not included (undefined), exit the function as this filter is optional.
    if (name === undefined) {
        return
    }

    // If "healthcareProfessionalName" is provided, reject empty or null values.
    if (name === null || name.trim() === '') {
        validateNameResults.hasErrors = true
        validateNameResults.errors?.push({
            field: 'healthcareProfessionalName',
            errorCode: ErrorCode.MISSING_INPUT,
            httpStatus: 400
        })
        return
    }

    if (name.length > 128) {
        validateNameResults.hasErrors = true
        validateNameResults.errors?.push({
            field: 'healthcareProfessionalName',
            errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
            httpStatus: 400
        })
    }

    if (hasScriptTags(name)) {
        validateNameResults.hasErrors = true
        validateNameResults.errors?.push({
            field: 'healthcareProfessionalName',
            errorCode: ErrorCode.INVALID_INPUT,
            httpStatus: 400
        })
    }

    if (isInvalidName(name)) {
        validateNameResults.hasErrors = true
        validateNameResults.errors?.push({
            field: 'healthcareProfessionalName',
            errorCode: ErrorCode.CONTAINS_INVALID_CHARACTER,
            httpStatus: 400
        })
    }
}

function validateSubmissionGoogleMapsUrl(
    filters: gqlTypes.SubmissionSearchFilters,
    validateSearchResults: Result<unknown>
): void {
    const mapUrl = filters.googleMapsUrl

    // Check if "googleMapsUrl" is provided in the search filters.
    // If not included (undefined), exit the function as this filter is optional.
    if (mapUrl === undefined) {
        return
    }

    // If "googleMapsUrl" is provided, reject empty or null values.
    if (mapUrl === null || mapUrl.trim() === '') {
        validateSearchResults.hasErrors = true
        validateSearchResults.errors?.push({
            field: 'googleMapsUrl',
            errorCode: ErrorCode.MISSING_INPUT,
            httpStatus: 400
        })
        return
    }

    if (mapUrl.length > 1028) {
        validateSearchResults.hasErrors = true
        validateSearchResults.errors?.push({
            field: 'googleMapsUrl',
            errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
            httpStatus: 400
        })
    }

    if (hasScriptTags(mapUrl)) {
        validateSearchResults.hasErrors = true
        validateSearchResults.errors?.push({
            field: 'googleMapsUrl',
            errorCode: ErrorCode.INVALID_INPUT,
            httpStatus: 400
        })
    }
}

function validateSearchLimit(
    filters: gqlTypes.SubmissionSearchFilters,
    validateSearchResults: Result<unknown>
): void {
    if (filters.limit && filters.limit > 1000) {
        validateSearchResults.hasErrors = true
        validateSearchResults.errors?.push({
            field: 'limit',
            errorCode: ErrorCode.MAX_LIMIT,
            httpStatus: 400
        })
    }

    if (filters.limit && filters.limit < 0) {
        validateSearchResults.hasErrors = true
        validateSearchResults.errors?.push({
            field: 'limit',
            errorCode: ErrorCode.MIN_LIMIT,
            httpStatus: 400
        })
    }
}

function validateSearchOffset(
    filters: gqlTypes.SubmissionSearchFilters,
    validateSearchResults: Result<unknown>
): void {
    if (filters.offset && filters.offset > 10000) {
        validateSearchResults.hasErrors = true
        validateSearchResults.errors?.push({
            field: 'offset',
            errorCode: ErrorCode.MAX_LIMIT,
            httpStatus: 400
        })
    }

    if (filters.offset && filters.offset < 0) {
        validateSearchResults.hasErrors = true
        validateSearchResults.errors?.push({
            field: 'offset',
            errorCode: ErrorCode.MIN_LIMIT,
            httpStatus: 400
        })
    }
}

export function validateSubmissionSearchFilters(filters: gqlTypes.SubmissionSearchFilters): Result<unknown> {
    const validateSearchResults: Result<unknown> = {
        data: undefined,
        hasErrors: false,
        errors: []
    }

    validateSubmissionOrderBy(filters, validateSearchResults)
    validateSubmissionSpokenLanguage(filters, validateSearchResults)
    validateSubmissionName(filters, validateSearchResults)
    validateSubmissionGoogleMapsUrl(filters, validateSearchResults)
    validateSearchLimit(filters, validateSearchResults)
    validateSearchOffset(filters, validateSearchResults)
    validateSubmissionStatusFilters(filters, validateSearchResults)
    validateSubmissionFacilityId(filters, validateSearchResults)
    validateSubmissionQuery(filters, validateSearchResults)

    return validateSearchResults
}

function validateSubmissionQuery(
    filters: gqlTypes.SubmissionSearchFilters,
    validateSearchResults: Result<unknown>
): void {
    if (typeof filters.query === 'string' && filters.query.length > LIST_QUERY_MAX) {
        validateSearchResults.hasErrors = true
        validateSearchResults.errors?.push({
            field: 'query',
            errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
            httpStatus: 400
        })
    }
}

const STATUS_FILTER_FLAGS = ['isPending', 'isOpen', 'isUnderReview', 'isApproved', 'isRejected'] as const

/** Every queue at most once each. */
export const SUBMISSION_QUEUES_MAX = Object.values(gqlTypes.SubmissionQueue).length

/**
 * One status filter at a time: isOpen already covers new and under review. Queues stand in for
 * the status flags, so a request uses one or the other.
 */
function validateSubmissionStatusFilters(
    filters: gqlTypes.SubmissionSearchFilters,
    validateSearchResults: Result<unknown>
): void {
    const flags = STATUS_FILTER_FLAGS.filter(flag => filters[flag] === true).length
    const queues = filters.queues ?? []
    if (queues.length > SUBMISSION_QUEUES_MAX) {
        validateSearchResults.hasErrors = true
        validateSearchResults.errors?.push({ field: 'queues', errorCode: ErrorCode.INVALID_INPUT, httpStatus: 400 })
    }
    if (flags > 1 || (flags > 0 && queues.length > 0)) {
        validateSearchResults.hasErrors = true
        validateSearchResults.errors?.push({ field: 'status', errorCode: ErrorCode.INVALID_INPUT, httpStatus: 400 })
    }
}

function validateSubmissionFacilityId(
    filters: gqlTypes.SubmissionSearchFilters,
    validateSearchResults: Result<unknown>
): void {
    if (filters.facilityId !== undefined && filters.facilityId !== null && !UUID_REGEX.test(filters.facilityId)) {
        validateSearchResults.hasErrors = true
        validateSearchResults.errors?.push({ field: 'facilityId', errorCode: ErrorCode.INVALID_ID, httpStatus: 400 })
    }
}

/** Facilities one openCorrectionCounts call may ask about: a moderation page holds at most 100 rows. */
export const OPEN_CORRECTION_COUNT_IDS_MAX = 100

export function validateOpenCorrectionCountIds(facilityIds: readonly string[]): Result<unknown> {
    if (facilityIds.length > OPEN_CORRECTION_COUNT_IDS_MAX) {
        return {
            data: undefined,
            hasErrors: true,
            errors: [{ field: 'facilityIds', errorCode: ErrorCode.MAX_LIMIT, httpStatus: 400 }]
        }
    }
    if (facilityIds.some(id => !UUID_REGEX.test(id))) {
        return {
            data: undefined,
            hasErrors: true,
            errors: [{ field: 'facilityIds', errorCode: ErrorCode.INVALID_ID, httpStatus: 400 }]
        }
    }
    return { data: undefined, hasErrors: false, errors: [] }
}

/** The most facilities one submitted professional, or professionals one submitted facility, may list. */
const SUBMISSION_FACILITY_IDS_MAX = 100

/** Refuses a linked-id list that is too long (MAX_LIMIT) or holds an id that is not a uuid (INVALID_ID). */
function validateLinkedIds(
    ids: readonly string[] | null | undefined,
    field: string,
    validationResults: Result<unknown>
): void {
    if ((ids?.length ?? 0) > SUBMISSION_FACILITY_IDS_MAX) {
        validationResults.hasErrors = true
        validationResults.errors?.push({ field, errorCode: ErrorCode.MAX_LIMIT, httpStatus: 400 })
    }
    if (ids?.some(id => !UUID_REGEX.test(id))) {
        validationResults.hasErrors = true
        validationResults.errors?.push({ field, errorCode: ErrorCode.INVALID_ID, httpStatus: 400 })
    }
}

/**
 * True for an https URL with a host and no sign-in part that the facility website check also accepts,
 * so a moderator can save the website the visitor gave.
 */
function isHttpsWebsite(value: string): boolean {
    try {
        const url = new URL(value)
        return url.protocol === 'https:' && url.hostname.includes('.') && url.username === '' && url.password === ''
            && isValidWebsite(value)
    } catch {
        return false
    }
}

/** An online-only clinic is named by its https website alone. Whether it runs from Japan is the moderator's check. */
function validateOnlineClinicWebsite(website: string, namesAnotherFacility: boolean, results: Result<unknown>): void {
    const errors: { field: string, errorCode: ErrorCode }[] = []
    if (namesAnotherFacility) {
        errors.push({ field: 'onlineClinicWebsite', errorCode: ErrorCode.SUBMISSION_ONLINE_CLINIC_CONFLICT })
    }
    if (!fitsFieldLimit('website', website)) {
        errors.push({ field: 'onlineClinicWebsite', errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG })
    } else if (!isHttpsWebsite(website) || hasScriptTags(website)) {
        errors.push({ field: 'onlineClinicWebsite', errorCode: ErrorCode.INVALID_WEBSITE })
    }
    if (errors.length > 0) {
        results.hasErrors = true
        results.errors?.push(...errors.map(error => ({ ...error, httpStatus: 400 })))
    }
}

/**
 * A new doctor submission names its facility with one of ours, a Maps link, or an online clinic website.
 * The Maps link is optional once a directory facility is picked.
 */
function validateSubmissionFacilityChoice(
    input: gqlTypes.CreateSubmissionInput,
    results: Result<unknown>
): void {
    const facilityId = input.facilityId

    if (facilityId !== undefined && facilityId !== null && !UUID_REGEX.test(facilityId)) {
        results.hasErrors = true
        results.errors?.push({ field: 'facilityId', errorCode: ErrorCode.INVALID_ID, httpStatus: 400 })
    }

    const mapsUrl = input.googleMapsUrl?.trim()
    const onlineWebsite = input.onlineClinicWebsite?.trim()
    if (!facilityId && !mapsUrl && !onlineWebsite) {
        results.hasErrors = true
        results.errors?.push({ field: 'facility', errorCode: ErrorCode.SUBMISSION_FACILITY_REQUIRED, httpStatus: 400 })
    }

    if (onlineWebsite) {
        validateOnlineClinicWebsite(onlineWebsite, Boolean(facilityId || mapsUrl), results)
    }

    // The same Maps check the public form runs, so any link it takes is still accepted.
    if (mapsUrl && !validateGoogleMapsUrlInput(mapsUrl)) {
        results.hasErrors = true
        results.errors?.push({
            field: 'googleMapsUrl',
            errorCode: ErrorCode.SUBMISSION_MAPS_URL_INVALID,
            httpStatus: 400
        })
    }
}

export function validateCreateSubmissionInputs(input:gqlTypes.CreateSubmissionInput): Result<unknown> {
    const validateSubmissionInputs: Result<unknown> = {
        data: undefined,
        hasErrors: false,
        errors: []
    }

    validateSubmissionName(input, validateSubmissionInputs)
    // A directory facility or an online clinic makes the Maps link optional, so a null is the same as none.
    if (!(input.googleMapsUrl === null && (input.facilityId || input.onlineClinicWebsite))) {
        validateSubmissionGoogleMapsUrl(input, validateSubmissionInputs)
    }
    validateSubmissionSpokenLanguage(input, validateSubmissionInputs)
    validateSubmissionFacilityChoice(input, validateSubmissionInputs)
    validateSubmissionNotes(input.notes, FIELD_LIMITS.submissionNotes, validateSubmissionInputs)

    return validateSubmissionInputs
}

/** Refuses a note that is too long or carries a script tag. A missing note is fine. */
function validateSubmissionNotes(
    notes: string | null | undefined,
    maxLength: number,
    results: Result<unknown>
): void {
    if (notes === undefined || notes === null) {
        return
    }
    if (notes.length > maxLength) {
        results.hasErrors = true
        results.errors?.push({ field: 'notes', errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG, httpStatus: 400 })
        // A note over the limit is refused already; scanning all of it would only cost time.
        return
    }
    if (hasScriptTags(notes)) {
        results.hasErrors = true
        results.errors?.push({ field: 'notes', errorCode: ErrorCode.INVALID_INPUT, httpStatus: 400 })
    }
}

export function isValidHpInput(hp: gqlTypes.CreateHealthcareProfessionalInput | null | undefined): boolean {
    if (!hp) { return false }
    if (!Array.isArray(hp.names) || hp.names.length === 0) { return false }

    const first = hp.names[0]

    if (!first.locale) { return false }
    if (!first.firstName) { return false }
    if (!first.lastName) { return false }

    return true
}

export function validateUpdateSubmissionInput(
    input: Partial<gqlTypes.UpdateSubmissionInput>
): Result<unknown> {
    const validationResults: Result<unknown> = {
        data: undefined,
        hasErrors: false,
        errors: []
    }

    if (input.healthcareProfessionalName !== undefined) {
        validateSubmissionName(
            { healthcareProfessionalName: input.healthcareProfessionalName } as gqlTypes.SubmissionSearchFilters,
            validationResults
        )
    }

    if (input.googleMapsUrl !== undefined) {
        validateSubmissionGoogleMapsUrl(
            { googleMapsUrl: input.googleMapsUrl } as gqlTypes.SubmissionSearchFilters,
            validationResults
        )
    }

    if (input.spokenLanguages !== undefined) {
        validateSubmissionSpokenLanguage(
            { spokenLanguages: input.spokenLanguages } as gqlTypes.SubmissionSearchFilters,
            validationResults
        )
    }

    validateSubmissionNotes(input.notes, MODERATOR_NOTES_MAX_LENGTH, validationResults)

    if (input.facility) {
        if (input.facility.nameEn && input.facility.nameEn.length > 128) {
            validationResults.hasErrors = true
            validationResults.errors?.push({
                field: 'facility.nameEn',
                errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
                httpStatus: 400
            })
        }

        if (input.facility.nameJa && input.facility.nameJa.length > 128) {
            validationResults.hasErrors = true
            validationResults.errors?.push({
                field: 'facility.nameJa',
                errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
                httpStatus: 400
            })
        }

        if (input.facility.contact) {
            const contactValidation = validateContactInput(input.facility.contact)

            if (contactValidation.hasErrors) {
                validationResults.hasErrors = true
                validationResults.errors?.push(...(contactValidation.errors ?? []))
            }
        }

        validateGooglePlaceId(input.facility.googlePlaceId, validationResults, 'facility.googlePlaceId')
        validatePaymentOptions(input.facility.paymentOptions, validationResults, 'facility.paymentOptions')
        validateCareServices(input.facility.careServices, validationResults, 'facility.careServices')
        if (input.facility.cityId && !UUID_REGEX.test(input.facility.cityId)) {
            validationResults.hasErrors = true
            validationResults.errors?.push({ field: 'facility.cityId', errorCode: ErrorCode.INVALID_ID, httpStatus: 400 })
        }
        // Existing professionals the moderator chose. Approval links them instead of creating one.
        validateLinkedIds(
            input.facility.healthcareProfessionalIds,
            'facility.healthcareProfessionalIds',
            validationResults
        )
    }

    if (input.healthcareProfessionals && input.healthcareProfessionals.length > 0) {
        input.healthcareProfessionals.forEach((hp, index) => {
            // The first linked facility becomes the facility approval links the professional to.
            validateLinkedIds(hp.facilityIds, `healthcareProfessionals[${index}].facilityIds`, validationResults)

            if (hp.names) {
                const namesValidation: Result<unknown> = {
                    data: undefined,
                    hasErrors: false,
                    errors: []
                }

                // A moderator may still be adding the second name; approval needs both.
                validateNames(hp.names, namesValidation, { requireBoth: false })
                if (namesValidation.hasErrors) {
                    validationResults.hasErrors = true
                    namesValidation.errors?.forEach(err => {
                        validationResults.errors?.push({
                            ...err,
                            field: err.field.replace('names', `healthcareProfessionals[${index}].names`)
                        })
                    })
                }
            }

            if (hp.degrees?.length) {
                const degreesValidation: Result<unknown> = {
                    data: undefined,
                    hasErrors: false,
                    errors: []
                }

                validateDegrees(hp.degrees, degreesValidation)
                if (degreesValidation.hasErrors) {
                    validationResults.hasErrors = true
                    degreesValidation.errors?.forEach(err => {
                        validationResults.errors?.push({
                            ...err,
                            field: `healthcareProfessionals[${index}].degrees`
                        })
                    })
                }
            }

            if (hp.specialties?.length) {
                const specialtiesValidation: Result<unknown> = {
                    data: undefined,
                    hasErrors: false,
                    errors: []
                }

                validateSpecialties(hp.specialties, specialtiesValidation)
                if (specialtiesValidation.hasErrors) {
                    validationResults.hasErrors = true
                    specialtiesValidation.errors?.forEach(err => {
                        validationResults.errors?.push({
                            ...err,
                            field: `healthcareProfessionals[${index}].specialties`
                        })
                    })
                }
            }

            if (hp.spokenLanguages !== undefined) {
                const languagesValidation: Result<unknown> = {
                    data: undefined,
                    hasErrors: false,
                    errors: []
                }

                validateSpokenLanguages(hp.spokenLanguages, languagesValidation)
                if (languagesValidation.hasErrors) {
                    validationResults.hasErrors = true
                    languagesValidation.errors?.forEach(err => {
                        validationResults.errors?.push({
                            ...err,
                            field: `healthcareProfessionals[${index}].spokenLanguages`
                        })
                    })
                }
            }

            validateGender(hp.gender, validationResults, `healthcareProfessionals[${index}].gender`)

            if (hp.additionalInfoForPatients && hp.additionalInfoForPatients.length > 2048) {
                validationResults.hasErrors = true
                validationResults.errors?.push({
                    field: `healthcareProfessionals[${index}].additionalInfoForPatients`,
                    errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
                    httpStatus: 400
                })
            }
        })
    }

    const statusFlags = [input.isUnderReview, input.isApproved, input.isRejected].filter(Boolean)

    if (statusFlags.length > 1) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'status',
            errorCode: ErrorCode.INVALID_INPUT,
            httpStatus: 400
        })
    }

    return validationResults
}

const APPROVAL_PROFESSIONAL_FIELDS = ['degrees', 'specialties'] as const

type ApprovalProfessionalFields = {
    id?: string | null
    names?: gqlTypes.LocalizedNameInput[] | null
    degrees?: readonly unknown[] | null
    specialties?: readonly unknown[] | null
}

/**
 * Degrees and specialties can be saved empty while a submission is still a draft, and so can
 * one of the two names. Approving a new professional requires each list and both the romaji and
 * the Japanese name. An existing professional already has them.
 */
export function validateApprovalProfessionalFields(input: {
    hpsId?: string | null
    facilityHealthcareProfessionalIds?: readonly string[] | null
    healthcareProfessionals?: readonly ApprovalProfessionalFields[] | null
}): Result<unknown> {
    const validationResults: Result<unknown> = {
        data: undefined,
        hasErrors: false,
        errors: []
    }

    const linksExistingProfessional = Boolean(input.hpsId)
        || (input.facilityHealthcareProfessionalIds?.length ?? 0) > 0

    if (linksExistingProfessional) {
        return validationResults
    }

    const professionals = input.healthcareProfessionals ?? []
    const professionalsToCheck = professionals.length > 0 ? professionals : [{}]

    professionalsToCheck.forEach((professional, index) => {
        if (professional.id) {
            return
        }

        APPROVAL_PROFESSIONAL_FIELDS.forEach(field => {
            if ((professional[field]?.length ?? 0) > 0) {
                return
            }

            validationResults.hasErrors = true
            validationResults.errors?.push({
                field: `healthcareProfessionals[${index}].${field}`,
                errorCode: ErrorCode.REQUIRED,
                httpStatus: 400
            })
        })

        const namesValidation: Result<unknown> = { data: undefined, hasErrors: false, errors: [] }
        const degrees = (professional.degrees ?? []).filter((degree): degree is string => typeof degree === 'string')
        if (degrees.length > 0 && licenseColumnsForDegrees(degrees).primaryLicense === null) {
            validationResults.hasErrors = true
            validationResults.errors?.push({
                field: `healthcareProfessionals[${index}].degrees`,
                errorCode: ErrorCode.PRIMARY_LICENSE_REQUIRED,
                httpStatus: 400
            })
        }

        validateNames(professional.names ? [...professional.names] : null, namesValidation)
        if (namesValidation.hasErrors) {
            validationResults.hasErrors = true
            namesValidation.errors?.forEach(err => {
                validationResults.errors?.push({
                    ...err,
                    field: err.field.replace('names', `healthcareProfessionals[${index}].names`)
                })
            })
        }
    })

    return validationResults
}