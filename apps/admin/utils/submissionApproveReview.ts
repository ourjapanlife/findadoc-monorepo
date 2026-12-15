import type { Facility, HealthcareProfessional, LocalizedNameInput } from '@findadoc/graphql'
import { Locale } from '@findadoc/graphql'
import { hasJapaneseCharacters, hasLatinCharacters, isInvalidName } from '@findadoc/utils'
import {
    invalidFacilityFields,
    type FacilityCheckedField,
    type FacilityValidationFields
} from '~/utils/moderationFormValidationUtils'
import { professionalNameFor } from '~/utils/professionalNames'

/** One thing that stops Approve: the label to name it by and the element to send the moderator to. */
export type ApproveProblem = {
    labelKey: string
    selector: string
}

const testIdSelector = (testId: string) => `[data-testid="${testId}"]`

const FACILITY_PROBLEMS: Readonly<Record<FacilityCheckedField, ApproveProblem>> = {
    nameEn: { labelKey: 'modFacilitySection.labelFacilityNameEn', selector: testIdSelector('mod-facility-section-nameEn') },
    nameJa: { labelKey: 'modFacilitySection.labelFacilityNameJa', selector: testIdSelector('mod-facility-section-nameJa') },
    phone: {
        labelKey: 'modFacilitySection.labelFacilityPhoneNumber',
        selector: testIdSelector('mod-facility-section-phone')
    },
    email: { labelKey: 'modFacilitySection.labelFacilityEmail', selector: testIdSelector('mod-facility-section-email') },
    website: {
        labelKey: 'modFacilitySection.labelFacilityWebsite',
        selector: testIdSelector('mod-facility-section-website')
    },
    postalCode: {
        labelKey: 'modFacilitySection.labelFacilityPostalCode',
        selector: testIdSelector('mod-facility-section-postalCode')
    },
    prefecture: {
        labelKey: 'modFacilitySection.labelFacilityPrefectureEn',
        selector: testIdSelector('mod-facility-section-prefectureEn')
    },
    cityEn: { labelKey: 'modFacilitySection.labelFacilityCityEn', selector: testIdSelector('mod-facility-section-cityEn') },
    cityJa: { labelKey: 'modFacilitySection.labelFacilityCityJa', selector: testIdSelector('mod-facility-section-cityJa') },
    addressLine1En: {
        labelKey: 'modFacilitySection.labelFacilityAddressLine1En',
        selector: testIdSelector('mod-facility-section-addressLine1En')
    },
    addressLine1Ja: {
        labelKey: 'modFacilitySection.labelFacilityAddressLine1Ja',
        selector: testIdSelector('mod-facility-section-addressLine1Ja')
    },
    addressLine2En: {
        labelKey: 'modFacilitySection.labelFacilityAddressLine2En',
        selector: testIdSelector('mod-facility-section-addressLine2En')
    },
    addressLine2Ja: {
        labelKey: 'modFacilitySection.labelFacilityAddressLine2Ja',
        selector: testIdSelector('mod-facility-section-addressLine2Ja')
    },
    googleMapsUrl: {
        labelKey: 'modFacilitySection.labelFacilityGoogleMapsUrl',
        selector: testIdSelector('mod-facility-section-google-maps')
    },
    mapLatitude: {
        labelKey: 'modFacilitySection.labelFacilityMapLatitude',
        selector: testIdSelector('mod-facility-section-mapLatitude')
    },
    mapLongitude: {
        labelKey: 'modFacilitySection.labelFacilityMapLongitude',
        selector: testIdSelector('mod-facility-section-mapLongitude')
    },
    japaneseInsuranceSource: {
        labelKey: 'modSubmissionForm.approveProblemInsuranceSource',
        selector: testIdSelector('mod-facility-section-japanese-insurance-source')
    }
}

const PROFESSIONAL_PROBLEMS = {
    romajiName: {
        labelKey: 'modHealthcareProfessionalSection.romajiName',
        selector: testIdSelector('mod-professional-name-romaji-lastName')
    },
    japaneseName: {
        labelKey: 'modHealthcareProfessionalSection.japaneseName',
        selector: testIdSelector('mod-professional-name-japanese-lastName')
    },
    degrees: {
        labelKey: 'modHealthcareProfessionalSection.selectPrimaryLicense',
        selector: testIdSelector('mod-healthcare-professional-primary-license')
    },
    specialties: {
        labelKey: 'modSubmissionForm.approveProblemSpecialties',
        selector: '[data-test-id="mod-healthcare-professional-section-specialties"]'
    },
    spokenLanguages: {
        labelKey: 'modHealthcareProfessionalSection.selectLocales',
        selector: '#locales'
    }
} as const satisfies Record<string, ApproveProblem>

type ProfessionalReviewFields = {
    names: readonly LocalizedNameInput[]
    degrees?: readonly unknown[] | null
    specialties?: readonly unknown[] | null
    spokenLanguages?: readonly unknown[] | null
}

const isCompleteName = (name: LocalizedNameInput | undefined) =>
    Boolean(name?.firstName.trim() && name.lastName.trim())

/**
 * The API's name rule: a first and a last name, no digit or symbol, no Japanese script in the
 * romaji name, and no Latin letters in the Japanese name.
 */
export function isApprovableName(name: LocalizedNameInput | undefined): boolean {
    if (!name || !isCompleteName(name)) {
        return false
    }
    const parts = [name.firstName, name.lastName, name.middleName ?? ''].filter(part => part !== '')
    const wrongScript = name.locale === Locale.JaJp ? hasLatinCharacters : hasJapaneseCharacters
    return parts.every(part => !isInvalidName(part) && !wrongScript(part))
}

function professionalProblems(fields: ProfessionalReviewFields): ApproveProblem[] {
    const problems: ApproveProblem[] = []
    if (!isApprovableName(professionalNameFor(fields.names, Locale.EnUs))) {
        problems.push(PROFESSIONAL_PROBLEMS.romajiName)
    }
    if (!isApprovableName(professionalNameFor(fields.names, Locale.JaJp))) {
        problems.push(PROFESSIONAL_PROBLEMS.japaneseName)
    }
    if ((fields.degrees?.length ?? 0) === 0) {
        problems.push(PROFESSIONAL_PROBLEMS.degrees)
    }
    if ((fields.specialties?.length ?? 0) === 0) {
        problems.push(PROFESSIONAL_PROBLEMS.specialties)
    }
    if ((fields.spokenLanguages?.length ?? 0) === 0) {
        problems.push(PROFESSIONAL_PROBLEMS.spokenLanguages)
    }
    return problems
}

/**
 * Everything Approve would refuse, all at once, so the moderator fixes it in one pass. A linked
 * clinic or professional replaces the new one, so its fields are not checked.
 */
export function submissionApproveProblems(input: {
    facility: FacilityValidationFields
    facilityLinked: boolean
    professional: ProfessionalReviewFields
    professionalsLinked: boolean
}): ApproveProblem[] {
    return [
        ...(input.facilityLinked ? [] : invalidFacilityFields(input.facility).map(field => FACILITY_PROBLEMS[field])),
        ...(input.professionalsLinked ? [] : professionalProblems(input.professional))
    ]
}

/** What Approve writes: a new or an existing clinic, and a new or an existing doctor. */
export type ApproveOutcomeKind = 'createBoth' | 'newDoctorExistingClinic' | 'newClinicExistingDoctor' | 'linkExisting'

export function approveOutcomeKind(facilityLinked: boolean, professionalsLinked: boolean): ApproveOutcomeKind {
    if (facilityLinked) {
        return professionalsLinked ? 'linkExisting' : 'newDoctorExistingClinic'
    }
    return professionalsLinked ? 'newClinicExistingDoctor' : 'createBoth'
}

/** The name to show for a person: romaji "Given Family", else Japanese "Family Given". */
export function displayPersonName(names: readonly LocalizedNameInput[]): string {
    const romaji = professionalNameFor(names, Locale.EnUs)
    if (isCompleteName(romaji) && romaji) {
        return [romaji.firstName, romaji.middleName, romaji.lastName].filter(Boolean).join(' ')
    }
    const japanese = professionalNameFor(names, Locale.JaJp)
    if (japanese && (japanese.lastName.trim() || japanese.firstName.trim())) {
        return `${japanese.lastName} ${japanese.firstName}`.trim()
    }
    return names.map(name => `${name.firstName} ${name.lastName}`.trim()).find(Boolean) ?? ''
}

/** A clinic's name for one line of text: English first, Japanese when there is no English. */
export function displayClinicName(facility: { nameEn?: string | null, nameJa?: string | null }): string {
    return facility.nameEn?.trim() || facility.nameJa?.trim() || ''
}

/** Lower case, full-width folded, spaces and punctuation dropped: "Tanaka  Clinic." is "tanakaclinic". */
export function normalizedNameKey(text: string): string {
    return text.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '')
}

/** The digits of a Japanese number, with +81 read as the leading 0. */
export function normalizedPhoneKey(phone: string): string {
    const digits = phone.replace(/\D/g, '')
    return digits.startsWith('81') && phone.trim().startsWith('+') ? `0${digits.slice(2)}` : digits
}

const MIN_NAME_KEY_LENGTH = 2
const MIN_PHONE_KEY_LENGTH = 9

export type ClinicDuplicateReason = 'name' | 'phone'

export type ClinicDuplicate = {
    facility: Pick<Facility, 'id' | 'nameEn' | 'nameJa'>
    reasons: ClinicDuplicateReason[]
}

/** Listed clinics with the same English or Japanese name, or the same phone number. */
export function possibleClinicDuplicates(
    fields: { nameEn: string, nameJa: string, phone: string },
    facilities: readonly (Pick<Facility, 'id' | 'nameEn' | 'nameJa'> & { contact?: { phone?: string | null } | null })[]
): ClinicDuplicate[] {
    const nameKeys = [fields.nameEn, fields.nameJa]
        .map(normalizedNameKey)
        .filter(key => key.length >= MIN_NAME_KEY_LENGTH)
    const phoneKey = normalizedPhoneKey(fields.phone)
    const checksPhone = phoneKey.length >= MIN_PHONE_KEY_LENGTH

    return facilities.flatMap(facility => {
        const reasons: ClinicDuplicateReason[] = []
        const facilityNameKeys = [facility.nameEn, facility.nameJa].map(name => normalizedNameKey(name ?? ''))
        if (nameKeys.some(key => facilityNameKeys.includes(key))) {
            reasons.push('name')
        }
        if (checksPhone && normalizedPhoneKey(facility.contact?.phone ?? '') === phoneKey) {
            reasons.push('phone')
        }
        return reasons.length > 0
            ? [{ facility: { id: facility.id, nameEn: facility.nameEn, nameJa: facility.nameJa }, reasons }]
            : []
    })
}

const personKey = (name: LocalizedNameInput) => `${name.locale}:${normalizedNameKey(`${name.lastName}${name.firstName}`)}`

/** Listed professionals with the same romaji or Japanese family and given name. */
export function possibleDoctorDuplicates<T extends Pick<HealthcareProfessional, 'id' | 'names'>>(
    names: readonly LocalizedNameInput[],
    professionals: readonly T[]
): T[] {
    const keys = names
        .filter(name => isCompleteName(name))
        .map(personKey)
    if (keys.length === 0) {
        return []
    }
    return professionals.filter(professional => professional.names.some(name => keys.includes(personKey(name))))
}

/**
 * The next submission to open after this one is decided: the row after it in the queue as the
 * list last showed it, or else the first row still in the queue. Null when the queue is empty.
 */
export function nextSubmissionId(
    previousOrder: readonly string[],
    currentId: string,
    refreshedOrder: readonly string[]
): string | null {
    const remaining = refreshedOrder.filter(id => id !== currentId)
    const currentIndex = previousOrder.indexOf(currentId)
    if (currentIndex !== -1) {
        const after = previousOrder.slice(currentIndex + 1).find(id => remaining.includes(id))
        if (after !== undefined) {
            return after
        }
    }
    return remaining[0] ?? null
}
