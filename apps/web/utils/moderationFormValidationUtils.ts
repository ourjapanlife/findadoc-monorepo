import type { CreateHealthcareProfessionalInput } from '@findadoc/graphql'
import {
    validateAddressLineEn,
    validateAddressLineJa,
    validateCityEn,
    validateCityJa,
    validateEmail,
    validateFloat,
    validateGoogleMapsUrlInput,
    validateNameEn,
    validateNameJa,
    validatePhoneNumber,
    validatePostalCode,
    validateWebsite
} from '~/utils/formValidations'
import { checkPrefectureNameMatch } from '~/utils/facilitiesUtils'
import { triggerFormValidationErrorMessages } from '~/utils/triggerFormValidationErrorMessages'
import { isValidJapaneseInsuranceSource, type JapaneseInsuranceChoice } from '~/utils/japaneseInsurance'

export type FacilityValidationFields = {
    nameEn: string
    nameJa: string
    mapLatitude: string
    mapLongitude: string
    /** Moderation facility section uses `googlemapsURL`; nested contact may use `googleMapsUrl`. */
    googleMapsUrl?: string
    googlemapsURL?: string
    prefectureEn?: string
    prefectureJa?: string
    contact?: {
        phone: string
        email?: string
        website?: string
        googleMapsUrl?: string
        address: {
            addressLine1En: string
            addressLine1Ja: string
            addressLine2En?: string
            addressLine2Ja?: string
            cityEn: string
            cityJa: string
            postalCode: string
            prefectureEn?: string
            prefectureJa?: string
        }
    }
    phone?: string
    email?: string
    website?: string
    online?: boolean
    japaneseInsurance?: JapaneseInsuranceChoice
    japaneseInsuranceSource?: string
    addressLine1En?: string
    addressLine1Ja?: string
    addressLine2En?: string
    addressLine2Ja?: string
    cityEn?: string
    cityJa?: string
    postalCode?: string
}

type HealthcareProfessionalValidationFields = Pick<
    CreateHealthcareProfessionalInput,
    'degrees' | 'specialties' | 'spokenLanguages'
>

type NormalizedFacilityValidationFields = {
    nameEn: string
    nameJa: string
    mapLatitude: string
    mapLongitude: string
    googleMapsUrl: string
    prefectureEn: string
    prefectureJa: string
    phone: string
    email: string
    website: string
    addressLine1En: string
    addressLine1Ja: string
    addressLine2En: string
    addressLine2Ja: string
    cityEn: string
    cityJa: string
    postalCode: string
    online: boolean
}

/** First defined value (nullish coalescing), without chaining ?? for eslint complexity. */
function pickStr(...candidates: (string | undefined)[]): string {
    for (const value of candidates) {
        if (value !== undefined && value !== null) {
            return value
        }
    }
    return ''
}

function pickStrTrim(...candidates: (string | undefined)[]): string {
    return pickStr(...candidates).trim()
}

function normalizeFacilityValidationFields(
    fields: FacilityValidationFields
): NormalizedFacilityValidationFields {
    const { contact } = fields
    const address = contact?.address

    return {
        nameEn: fields.nameEn,
        nameJa: fields.nameJa,
        mapLatitude: fields.mapLatitude,
        mapLongitude: fields.mapLongitude,
        googleMapsUrl: pickStrTrim(
            contact?.googleMapsUrl,
            fields.googleMapsUrl,
            fields.googlemapsURL
        ),
        prefectureEn: pickStrTrim(address?.prefectureEn, fields.prefectureEn),
        prefectureJa: pickStrTrim(address?.prefectureJa, fields.prefectureJa),
        phone: pickStr(contact?.phone, fields.phone),
        email: pickStr(contact?.email, fields.email),
        website: pickStr(contact?.website, fields.website),
        addressLine1En: pickStr(address?.addressLine1En, fields.addressLine1En),
        addressLine1Ja: pickStr(address?.addressLine1Ja, fields.addressLine1Ja),
        addressLine2En: pickStr(address?.addressLine2En, fields.addressLine2En),
        addressLine2Ja: pickStr(address?.addressLine2Ja, fields.addressLine2Ja),
        cityEn: pickStr(address?.cityEn, fields.cityEn),
        cityJa: pickStr(address?.cityJa, fields.cityJa),
        postalCode: pickStr(address?.postalCode, fields.postalCode),
        online: fields.online === true
    }
}

/** The facility fields the moderation form checks, in the order the form shows them. */
export const FACILITY_CHECKED_FIELDS = [
    'nameEn', 'nameJa', 'phone', 'email', 'website',
    'addressLine1En', 'addressLine1Ja', 'addressLine2En', 'addressLine2Ja',
    'cityEn', 'cityJa', 'postalCode', 'mapLatitude', 'mapLongitude', 'googleMapsUrl', 'prefecture',
    'japaneseInsuranceSource'
] as const

/** A facility field the moderation form checks before saving or approving. */
export type FacilityCheckedField = typeof FACILITY_CHECKED_FIELDS[number]

type FieldCheck = readonly [FacilityCheckedField, boolean]

function contactChecks(fields: NormalizedFacilityValidationFields): FieldCheck[] {
    return [
        ['nameEn', validateNameEn(fields.nameEn)],
        ['nameJa', validateNameJa(fields.nameJa)],
        ['phone', validatePhoneNumber(fields.phone)],
        ['email', !fields.email || validateEmail(fields.email)],
        ['website', !fields.website || validateWebsite(fields.website)]
    ]
}

function addressChecks(fields: NormalizedFacilityValidationFields): FieldCheck[] {
    const prefecturesPresent = fields.prefectureEn.length > 0 && fields.prefectureJa.length > 0
    const prefecturesConsistent = checkPrefectureNameMatch({
        prefectureEn: fields.prefectureEn,
        prefectureJa: fields.prefectureJa
    })
    return [
        ['postalCode', validatePostalCode(fields.postalCode)],
        ['prefecture', prefecturesPresent && prefecturesConsistent],
        ['cityEn', validateCityEn(fields.cityEn)],
        ['cityJa', validateCityJa(fields.cityJa)],
        ['addressLine1En', validateAddressLineEn(fields.addressLine1En)],
        ['addressLine1Ja', validateAddressLineJa(fields.addressLine1Ja)],
        ['addressLine2En', !fields.addressLine2En || validateAddressLineEn(fields.addressLine2En)],
        ['addressLine2Ja', !fields.addressLine2Ja || validateAddressLineJa(fields.addressLine2Ja)],
        ['googleMapsUrl', validateGoogleMapsUrlInput(fields.googleMapsUrl)],
        ['mapLatitude', validateFloat(fields.mapLatitude)],
        ['mapLongitude', validateFloat(fields.mapLongitude)]
    ]
}

/** Every facility field that is missing or invalid, in the order the form shows them. */
export function invalidFacilityFields(fields: FacilityValidationFields): FacilityCheckedField[] {
    const normalized = normalizeFacilityValidationFields(fields)
    const checks: FieldCheck[] = [
        ...contactChecks(normalized),
        ...(normalized.online ? [] : addressChecks(normalized)),
        ['japaneseInsuranceSource', isValidJapaneseInsuranceSource(fields.japaneseInsuranceSource)]
    ]
    return checks.filter(([, valid]) => !valid).map(([field]) => field)
}

export function validateModerationFacilityFields(fields: FacilityValidationFields): boolean {
    triggerFormValidationErrorMessages('mod-input-field')
    return invalidFacilityFields(fields).length === 0
}

export function hasRequiredHealthcareProfessionalSelections(
    fields: HealthcareProfessionalValidationFields
): boolean {
    return (fields.degrees?.length ?? 0) > 0
      && (fields.specialties?.length ?? 0) > 0
      && (fields.spokenLanguages?.length ?? 0) > 0
}
