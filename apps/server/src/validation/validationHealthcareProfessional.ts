import * as gqlTypes from '@findadoc/graphql'
import { isInvalidName, hasJapaneseCharacters, hasLatinCharacters } from '../../utils/stringUtils.js'
import { ErrorCode, Result } from '../result.js'
import { UUID_REGEX } from './validateFacility.js'
import { LIST_QUERY_MAX } from '../search/listQuery.js'

/** The two locales a professional name is stored in: romaji and Japanese script (#282). */
export const PROFESSIONAL_NAME_LOCALES = [gqlTypes.Locale.EnUs, gqlTypes.Locale.JaJp] as const

/** True for `en_US` and `ja_JP`, the only locales a professional name may use (#282). */
/**
 * Titles that are not a person's name. A source that writes "Takahashi Sensei" or 高橋先生
 * leaves the title where a given name belongs, so a stored name never holds one.
 */
const TITLES_NOT_NAMES = new Set([
    '先生', '医師', '院長', '副院長', 'ドクター', '歯科医師',
    'sensei', 'doctor', 'dr', 'dr.', 'incho'
])

/** True when a name part is only a title, such as 先生 or Sensei. */
export function isTitleNotName(namePart: string | null | undefined): boolean {
    return TITLES_NOT_NAMES.has(namePart?.trim().toLowerCase() ?? '')
}

export function isProfessionalNameLocale(locale: string): locale is typeof PROFESSIONAL_NAME_LOCALES[number] {
    return PROFESSIONAL_NAME_LOCALES.some(allowed => allowed === locale)
}

/**
 * Checks a professional's names. A professional has one romaji name (`en_US`) and one Japanese
 * name (`ja_JP`), and no other locale (#282). Only the romaji name has a middle name.
 *
 * `requireBoth: false` is for a submission that a moderator is still filling in: one of the two
 * names may be missing there. Creating or updating a professional, and approving a submission,
 * require both.
 */
export function validateNames(
    names: gqlTypes.LocalizedNameInput[] | undefined | null,
    validationResults: Result<unknown>,
    options: { requireBoth: boolean } = { requireBoth: true }
): void {
    if (!names || !names.length) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'names',
            errorCode: ErrorCode.REQUIRED,
            httpStatus: 400
        })
        return
    }

    if (names.length > PROFESSIONAL_NAME_LOCALES.length) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'names',
            errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
            httpStatus: 400
        })
        return
    }

    const localesUsed: string[] = []

    names.forEach((nameObject, index) => {
        const isDuplicateLocale: boolean = localesUsed.includes(nameObject.locale)

        if (isDuplicateLocale) {
            validationResults.hasErrors = true
            validationResults.errors?.push({
                field: `names[${index}].locale`,
                errorCode: ErrorCode.CONTAINS_DUPLICATE_LOCAL,
                httpStatus: 400
            })
        } else {
            localesUsed.push(nameObject.locale)
        }

        // 30 characters is the limit on passports and driver's licenses 
        if (nameObject.firstName.length > 30) {
            validationResults.hasErrors = true
            validationResults.errors?.push({
                field: `names[${index}].firstName`,
                errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
                httpStatus: 400
            })
        }

        if (!nameObject.firstName?.trim()) {
            validationResults.hasErrors = true
            validationResults.errors?.push({
                field: `names[${index}].firstName`,
                errorCode: ErrorCode.MISSING_INPUT,
                httpStatus: 400
            })
        }

        // 35 characters, since people can have 2 middle names, so 5 characters extra as a buffer
        if (nameObject.middleName && nameObject.middleName.length > 35) {
            validationResults.hasErrors = true
            validationResults.errors?.push({
                field: `names[${index}].middleName`,
                errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
                httpStatus: 400
            })
        }

        if (nameObject.middleName && !nameObject.middleName?.trim()) {
            validationResults.hasErrors = true
            validationResults.errors?.push({
                field: `names[${index}].middleName`,
                errorCode: ErrorCode.MISSING_INPUT,
                httpStatus: 400
            })
        }

        // 30 characters is the limit on passports and driver's licenses 
        if (nameObject.lastName.length > 30) {
            validationResults.hasErrors = true
            validationResults.errors?.push({
                field: `names[${index}].lastName`,
                errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
                httpStatus: 400
            })
        }

        if (!nameObject.lastName?.trim()) {
            validationResults.hasErrors = true
            validationResults.errors?.push({
                field: `names[${index}].lastName`,
                errorCode: ErrorCode.MISSING_INPUT,
                httpStatus: 400
            })
        }

        const containsInvalidCharFirstName = isInvalidName(nameObject.firstName)
        const containsInvalidCharLastName = isInvalidName(nameObject.lastName)
        const containsInvalidCharMiddleName = nameObject.middleName ? isInvalidName(nameObject.middleName) : false

        if (containsInvalidCharFirstName) {
            validationResults.hasErrors = true
            validationResults.errors?.push({
                field: `names[${index}].firstName`,
                errorCode: ErrorCode.CONTAINS_INVALID_CHARACTER,
                httpStatus: 400
            })
        }

        if (containsInvalidCharMiddleName) {
            validationResults.hasErrors = true
            validationResults.errors?.push({
                field: `names[${index}].middleName`,
                errorCode: ErrorCode.CONTAINS_INVALID_CHARACTER,
                httpStatus: 400
            })
        }

        if (containsInvalidCharLastName) {
            validationResults.hasErrors = true
            validationResults.errors?.push({
                field: `names[${index}].lastName`,
                errorCode: ErrorCode.CONTAINS_INVALID_CHARACTER,
                httpStatus: 400
            })
        }

        validateNameLocaleCharacters(nameObject, index, validationResults)

        if (!isProfessionalNameLocale(nameObject.locale)) {
            validationResults.hasErrors = true
            validationResults.errors?.push({
                field: `names[${index}].locale`,
                errorCode: ErrorCode.NAME_LOCALE_NOT_ALLOWED,
                httpStatus: 400
            })
        }

        if (nameObject.locale === gqlTypes.Locale.JaJp && nameObject.middleName?.trim()) {
            validationResults.hasErrors = true
            validationResults.errors?.push({
                field: `names[${index}].middleName`,
                errorCode: ErrorCode.MIDDLE_NAME_NOT_ALLOWED,
                httpStatus: 400
            })
        }
    })

    if (options.requireBoth) {
        validateNamesAreNotTitles(names, validationResults)
        PROFESSIONAL_NAME_LOCALES
            .filter(locale => !names.some(name => name.locale === locale))
            .forEach(locale => {
                validationResults.hasErrors = true
                validationResults.errors?.push({
                    field: `names.${locale}`,
                    errorCode: ErrorCode.NAME_LOCALE_REQUIRED,
                    httpStatus: 400
                })
            })
    }
}

// A draft may still hold the submitter's free text. A stored or approved professional may not.
function validateNamesAreNotTitles(names: gqlTypes.LocalizedNameInput[], validationResults: Result<unknown>): void {
    names.forEach((nameObject, index) => {
        const parts = [
            ['firstName', nameObject.firstName],
            ['middleName', nameObject.middleName],
            ['lastName', nameObject.lastName]
        ] as const
        parts.filter(([, value]) => isTitleNotName(value)).forEach(([field]) => {
            validationResults.hasErrors = true
            validationResults.errors?.push({
                field: `names[${index}].${field}`,
                errorCode: ErrorCode.NAME_IS_A_TITLE,
                httpStatus: 400
            })
        })
    })
}

function validateNameLocaleCharacters(
    nameObject: gqlTypes.LocalizedNameInput,
    index: number,
    validationResults: Result<unknown>
): void {
    switch (nameObject.locale) {
        case gqlTypes.Locale.EnUs: {
            const containsJapaneseCharFirstName = hasJapaneseCharacters(nameObject.firstName)
            const containsJapaneseCharLastName = hasJapaneseCharacters(nameObject.lastName)
            const containsJapaneseCharMiddleName = nameObject.middleName
                ? hasJapaneseCharacters(nameObject.middleName)
                : false

            if (containsJapaneseCharFirstName) {
                validationResults.hasErrors = true
                validationResults.errors?.push({
                    field: `names[${index}].firstName`,
                    errorCode: ErrorCode.CONTAINS_JAPANESE_CHARACTER,
                    httpStatus: 400
                })
            }

            if (containsJapaneseCharMiddleName) {
                validationResults.hasErrors = true
                validationResults.errors?.push({
                    field: `names[${index}].middleName`,
                    errorCode: ErrorCode.CONTAINS_JAPANESE_CHARACTER,
                    httpStatus: 400
                })
            }

            if (containsJapaneseCharLastName) {
                validationResults.hasErrors = true
                validationResults.errors?.push({
                    field: `names[${index}].lastName`,
                    errorCode: ErrorCode.CONTAINS_JAPANESE_CHARACTER,
                    httpStatus: 400
                })
            }
            break
        }
        case gqlTypes.Locale.JaJp: {
            const containsLatinCharFirstName = hasLatinCharacters(nameObject.firstName)
            const containsLatinCharLastName = hasLatinCharacters(nameObject.lastName)
            const containsLatinCharMiddleName = nameObject.middleName
                ? hasLatinCharacters(nameObject.middleName)
                : false

            if (containsLatinCharFirstName) {
                validationResults.hasErrors = true
                validationResults.errors?.push({
                    field: `names[${index}].firstName`,
                    errorCode: ErrorCode.CONTAINS_LATIN_CHARACTER,
                    httpStatus: 400
                })
            }

            if (containsLatinCharMiddleName) {
                validationResults.hasErrors = true
                validationResults.errors?.push({
                    field: `names[${index}].middleName`,
                    errorCode: ErrorCode.CONTAINS_LATIN_CHARACTER,
                    httpStatus: 400
                })
            }

            if (containsLatinCharLastName) {
                validationResults.hasErrors = true
                validationResults.errors?.push({
                    field: `names[${index}].lastName`,
                    errorCode: ErrorCode.CONTAINS_LATIN_CHARACTER,
                    httpStatus: 400
                })
            }
        }
    }
}

export function validateDegrees(
    degrees: gqlTypes.InputMaybe<gqlTypes.Degree[]> | undefined,
    validationResults: Result<unknown>
): void {
    if (!degrees || !degrees.length) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'degrees',
            errorCode: ErrorCode.REQUIRED,
            httpStatus: 400
        })
        return
    }

    if (degrees && degrees.length > 64) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'degrees',
            errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
            httpStatus: 400
        })
    }
}

export function validateProfessionalsSearchInput(
    searchInput: gqlTypes.InputMaybe<gqlTypes.HealthcareProfessionalSearchFilters> | undefined
): Result<unknown> {
    const validationResults: Result<unknown> = {
        data: [],
        hasErrors: false,
        errors: []
    }

    if (!searchInput) {
        return validationResults
    }

    if (searchInput.query && searchInput.query.length > LIST_QUERY_MAX) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'query',
            errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
            httpStatus: 400
        })
    }

    if (searchInput.specialties && searchInput.specialties.length > 48) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'specialties',
            errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
            httpStatus: 400
        })
    }

    if (searchInput.spokenLanguages && searchInput.spokenLanguages.length > 64) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'spokenLanguages',
            errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
            httpStatus: 400
        })
    }

    // Facility IDs go into the PostgREST URL and are compared to a uuid column,
    // so cap the list and reject anything that is not a UUID instead of letting Postgres fail.
    if (searchInput.facilityIds && searchInput.facilityIds.length > 100) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'facilityIds',
            errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
            httpStatus: 400
        })
    }

    if (searchInput.facilityIds?.some(id => !UUID_REGEX.test(id))) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'facilityIds',
            errorCode: ErrorCode.INVALID_ID,
            httpStatus: 400
        })
    }

    if (searchInput.offset && searchInput.offset > 100000) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'offset',
            errorCode: ErrorCode.MAX_LIMIT,
            httpStatus: 400
        })
    }

    if (searchInput.offset && searchInput.offset < 0) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'offset',
            errorCode: ErrorCode.MIN_LIMIT,
            httpStatus: 400
        })
    }

    if (searchInput.limit && searchInput.limit > 1000) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'limit',
            errorCode: ErrorCode.MAX_LIMIT,
            httpStatus: 400
        })
    }

    if (searchInput.limit && searchInput.limit < 0) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'limit',
            errorCode: ErrorCode.MIN_LIMIT,
            httpStatus: 400
        })
    }

    return validationResults
}

export function validateSpecialties(
    specialties: gqlTypes.Specialty[] | undefined | null,
    validationResults: Result<unknown>
): void {
    if (!specialties || !specialties.length) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'specialties',
            errorCode: ErrorCode.REQUIRED,
            httpStatus: 400
        })
        return
    }

    if (specialties.length > 32) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'specialties',
            errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
            httpStatus: 400
        })
    }
}

export function validateSpokenLanguages(
    spokenLanguages: gqlTypes.Locale[] | undefined | null,
    validationResults: Result<unknown>
): void {
    if (!spokenLanguages || !spokenLanguages.length) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'spokenLanguages',
            errorCode: ErrorCode.REQUIRED,
            httpStatus: 400
        })
        return
    }

    if (spokenLanguages && spokenLanguages.length > 16) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'spokenLanguages',
            errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG,
            httpStatus: 400
        })
    }
}

const GENDER_VALUES: readonly string[] = Object.values(gqlTypes.Gender)

/** True for the four professional genders: MALE, FEMALE, UNSPECIFIED, and UNKNOWN (#224). */
export function isGender(value: unknown): value is gqlTypes.Gender {
    return typeof value === 'string' && GENDER_VALUES.includes(value)
}

/**
 * Checks a professional's gender (#224). Absent (`undefined` or `null`) is allowed: a new
 * professional is then UNKNOWN, and an update leaves the stored gender alone.
 * GraphQL already refuses an unknown enum value; this also covers a submission draft,
 * which is stored as JSON.
 */
export function validateGender(
    gender: unknown,
    validationResults: Result<unknown>,
    field = 'gender'
): void {
    if (gender === undefined || gender === null || isGender(gender)) {
        return
    }

    validationResults.hasErrors = true
    validationResults.errors?.push({
        field,
        errorCode: ErrorCode.INVALID_GENDER,
        httpStatus: 400
    })
}

export function validateUpdateProfessionalInput(input: Partial<gqlTypes.UpdateHealthcareProfessionalInput>)
: Result<unknown> {
    const validationResults: Result<unknown> = {
        data: undefined,
        hasErrors: false,
        errors: []
    }

    if (Object.keys(input).length < 1) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'input',
            errorCode: ErrorCode.MISSING_INPUT,
            httpStatus: 400
        })
        return validationResults
    }

    if (input.names) {
        validateNames(input.names, validationResults)
    }
    if (input.degrees) {
        validateDegrees(input.degrees, validationResults)
    }

    if (input.specialties) {
        validateSpecialties(input.specialties, validationResults)
    }

    if (input.spokenLanguages) {
        validateSpokenLanguages(input.spokenLanguages, validationResults)
    }

    validateGender(input.gender, validationResults)

    return validationResults
}

export function validateCreateProfessionalInput(input: gqlTypes.CreateHealthcareProfessionalInput)
: Result<unknown> {
    const validationResults: Result<unknown> = {
        data: undefined,
        hasErrors: false,
        errors: []
    }

    //business rule: at least one facility id is required
    if (!input.facilityIds || input.facilityIds.length < 1) {
        validationResults.hasErrors = true
        validationResults.errors?.push({
            field: 'facilityIds',
            errorCode: ErrorCode.CREATEPROFFESIONAL_FACILITYIDS_REQUIRED,
            httpStatus: 400
        })
    }

    validateNames(input.names, validationResults)
    validateDegrees(input.degrees, validationResults)
    validateSpecialties(input.specialties, validationResults)
    validateSpokenLanguages(input.spokenLanguages, validationResults)
    validateGender(input.gender, validationResults)

    return validationResults
}
