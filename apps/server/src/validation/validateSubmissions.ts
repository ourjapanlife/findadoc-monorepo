import * as gqlTypes from '@findadoc/graphql'
import { ErrorCode, Result } from '../result.js'
import { hasScriptTags, isInvalidName } from '../../utils/stringUtils.js'
import { UUID_REGEX, validateContactInput, validateGooglePlaceId, validatePaymentOptions } from './validateFacility.js'
import { validateNames, validateDegrees, validateSpecialties, validateSpokenLanguages } from './validationHealthcareProfessional.js'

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

    return validateSearchResults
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

/** The longest facility name a visitor may type on the public form. The database caps it too. */
export const SUBMISSION_FACILITY_NAME_MAX_LENGTH = 200

/**
 * A new doctor submission names its facility with a Maps link, a directory facility, a typed
 * facility name, or any mix of them. A Maps link alone was not always enough for moderators.
 */
function validateSubmissionFacilityChoice(
    input: gqlTypes.CreateSubmissionInput,
    results: Result<unknown>
): void {
    const refuse = (field: string, errorCode: ErrorCode) => {
        results.hasErrors = true
        results.errors?.push({ field, errorCode, httpStatus: 400 })
    }
    const facilityId = input.facilityId
    const facilityName = input.facilityName

    if (facilityId !== undefined && facilityId !== null && !UUID_REGEX.test(facilityId)) {
        refuse('facilityId', ErrorCode.INVALID_ID)
    }

    if (facilityName !== undefined && facilityName !== null) {
        if (facilityName.trim() === '') {
            refuse('facilityName', ErrorCode.MISSING_INPUT)
        } else if (facilityName.trim().length > SUBMISSION_FACILITY_NAME_MAX_LENGTH) {
            refuse('facilityName', ErrorCode.INVALID_LENGTH_TOO_LONG)
        } else if (hasScriptTags(facilityName)) {
            refuse('facilityName', ErrorCode.INVALID_INPUT)
        }
    }

    const hasMapsUrl = Boolean(input.googleMapsUrl?.trim())
    const hasFacilityId = Boolean(facilityId)
    const hasFacilityName = Boolean(facilityName?.trim())

    if (!hasMapsUrl && !hasFacilityId && !hasFacilityName) {
        refuse('facility', ErrorCode.SUBMISSION_FACILITY_REQUIRED)
    }
}

export function validateCreateSubmissionInputs(input:gqlTypes.CreateSubmissionInput): Result<unknown> {
    const validateSubmissionInputs: Result<unknown> = {
        data: undefined,
        hasErrors: false,
        errors: []
    }

    validateSubmissionName(input, validateSubmissionInputs)
    validateSubmissionGoogleMapsUrl(input, validateSubmissionInputs)
    validateSubmissionSpokenLanguage(input, validateSubmissionInputs)
    validateSubmissionFacilityChoice(input, validateSubmissionInputs)

    return validateSubmissionInputs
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

    if (input.notes !== undefined && input.notes !== null) {
        if (input.notes.length > 4096) {
            validationResults.hasErrors = true
            validationResults.errors?.push({
                field: 'notes',
                errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
                httpStatus: 400
            })
        }

        if (hasScriptTags(input.notes)) {
            validationResults.hasErrors = true
            validationResults.errors?.push({
                field: 'notes',
                errorCode: ErrorCode.INVALID_INPUT,
                httpStatus: 400
            })
        }
    }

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
    }

    if (input.healthcareProfessionals && input.healthcareProfessionals.length > 0) {
        input.healthcareProfessionals.forEach((hp, index) => {
            // The first linked facility becomes the facility approval links the professional to.
            if (hp.facilityIds?.some(id => !UUID_REGEX.test(id)) || (hp.facilityIds?.length ?? 0) > 100) {
                validationResults.hasErrors = true
                validationResults.errors?.push({
                    field: `healthcareProfessionals[${index}].facilityIds`,
                    errorCode: ErrorCode.INVALID_ID,
                    httpStatus: 400
                })
            }

            if (hp.names) {
                const namesValidation: Result<unknown> = {
                    data: undefined,
                    hasErrors: false,
                    errors: []
                }

                // A moderator may still be adding the second name; approval needs both (#282).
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
 * the Japanese name (#282). An existing professional already has them.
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