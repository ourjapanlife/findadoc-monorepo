import {
    Degree,
    Gender,
    JapaneseInsurance,
    type Facility,
    type PaymentType,
    type HealthcareProfessional
} from '@findadoc/graphql'
import { PAYMENT_TYPES } from '@findadoc/utils'

/*
 * The "More filters" on /search (#336): the doctor's type and gender, and the clinic's Japanese
 * insurance and payment. Each filter matches only a fact on record. An unknown gender, an
 * unknown insurance answer, or an empty payment list never matches, and "Any" is no filter.
 *
 * The URL carries these fixed words only (`type=doctor&gender=female`), never user input.
 */

export const PROFESSIONAL_TYPE = {
    DOCTOR: 'doctor',
    DENTIST: 'dentist'
} as const

export type ProfessionalType = typeof PROFESSIONAL_TYPE[keyof typeof PROFESSIONAL_TYPE]

export const PROFESSIONAL_TYPES: readonly ProfessionalType[] = [PROFESSIONAL_TYPE.DOCTOR, PROFESSIONAL_TYPE.DENTIST]

export function isProfessionalType(value: unknown): value is ProfessionalType {
    return typeof value === 'string' && (PROFESSIONAL_TYPES as readonly string[]).includes(value)
}

export const DOCTOR_GENDER = {
    FEMALE: 'female',
    MALE: 'male'
} as const

export type DoctorGender = typeof DOCTOR_GENDER[keyof typeof DOCTOR_GENDER]

export const DOCTOR_GENDERS: readonly DoctorGender[] = [DOCTOR_GENDER.FEMALE, DOCTOR_GENDER.MALE]

export function isDoctorGender(value: unknown): value is DoctorGender {
    return typeof value === 'string' && (DOCTOR_GENDERS as readonly string[]).includes(value)
}

export const INSURANCE_FILTER = {
    ACCEPTED: 'accepted',
    SELF_PAY: 'self-pay'
} as const

export type InsuranceFilter = typeof INSURANCE_FILTER[keyof typeof INSURANCE_FILTER]

export const INSURANCE_FILTERS: readonly InsuranceFilter[] = [INSURANCE_FILTER.ACCEPTED, INSURANCE_FILTER.SELF_PAY]

export function isInsuranceFilter(value: unknown): value is InsuranceFilter {
    return typeof value === 'string' && (INSURANCE_FILTERS as readonly string[]).includes(value)
}

/** 医師: a medical license. MD+DO with no primary yet is still a doctor. */
const MEDICAL_LICENSES: readonly Degree[] = [Degree.Md, Degree.Do]
/** 歯科医師: a dental license. DDS+DMD with no primary yet is still a dentist. */
const DENTAL_LICENSES: readonly Degree[] = [Degree.Dds, Degree.Dmd]

/**
 * Doctor or dentist, from the primary license, or from the submitted degrees while a moderator
 * has not picked one (#1014). A list with both kinds, or neither, is not a type on record.
 */
export function professionalTypeOf(professional: Pick<HealthcareProfessional, 'primaryLicense' | 'degrees'>):
ProfessionalType | undefined {
    const licenses = professional.primaryLicense ? [professional.primaryLicense] : professional.degrees ?? []
    const medical = licenses.some(degree => MEDICAL_LICENSES.includes(degree))
    const dental = licenses.some(degree => DENTAL_LICENSES.includes(degree))
    if (medical && !dental) return PROFESSIONAL_TYPE.DOCTOR
    if (dental && !medical) return PROFESSIONAL_TYPE.DENTIST
    return undefined
}

const GENDER_ON_RECORD: Readonly<Record<DoctorGender, Gender>> = {
    [DOCTOR_GENDER.FEMALE]: Gender.Female,
    [DOCTOR_GENDER.MALE]: Gender.Male
}

/** No filter matches everyone. `UNKNOWN` and `UNSPECIFIED` match neither gender. */
export function matchesProfessionalType(
    professional: Pick<HealthcareProfessional, 'primaryLicense' | 'degrees'>,
    selected: ProfessionalType | undefined
): boolean {
    return selected === undefined || professionalTypeOf(professional) === selected
}

export function matchesDoctorGender(
    professional: Pick<HealthcareProfessional, 'gender'>,
    selected: DoctorGender | undefined
): boolean {
    return selected === undefined || professional.gender === GENDER_ON_RECORD[selected]
}

/** The filter word for a gender on record; `UNKNOWN` and `UNSPECIFIED` have none. */
export function doctorGenderOf(gender: Gender | null | undefined): DoctorGender | undefined {
    return DOCTOR_GENDERS.find(word => GENDER_ON_RECORD[word] === gender)
}

const INSURANCE_ON_RECORD: Readonly<Record<InsuranceFilter, JapaneseInsurance>> = {
    [INSURANCE_FILTER.ACCEPTED]: JapaneseInsurance.Accepted,
    [INSURANCE_FILTER.SELF_PAY]: JapaneseInsurance.NotAccepted
}

/** An unknown answer (null) matches neither "takes it" nor "self-pay only" (#18). */
export function matchesInsurance(
    facility: Pick<Facility, 'japaneseInsurance'>,
    selected: InsuranceFilter | undefined
): boolean {
    return selected === undefined || facility.japaneseInsurance === INSURANCE_ON_RECORD[selected]
}

/** A clinic that takes any picked type matches. An empty list is unknown and matches none (#20). */
export function matchesPayment(
    facility: Pick<Facility, 'paymentOptions'>,
    selected: readonly PaymentType[] | undefined
): boolean {
    if (!selected?.length) return true
    return (facility.paymentOptions ?? []).some(option => selected.includes(option.paymentType))
}

/** `CREDIT_CARD` is `credit-card` in the URL. */
export function paymentSearchParam(paymentType: PaymentType): string {
    return paymentType.toLowerCase().replaceAll('_', '-')
}

const PAYMENT_BY_PARAM = new Map<string, PaymentType>(PAYMENT_TYPES.map(type => [paymentSearchParam(type), type]))

/** `cash,credit-card` → the known types once each, in display order. Unknown words are dropped. */
export function parsePaymentParam(raw: string | undefined): PaymentType[] | undefined {
    if (!raw) return undefined
    const picked = new Set(raw.split(',')
        .map(part => PAYMENT_BY_PARAM.get(part.trim().toLowerCase()))
        .filter((type): type is PaymentType => type !== undefined))
    const types = PAYMENT_TYPES.filter(type => picked.has(type))
    return types.length ? types : undefined
}

export function buildPaymentParam(types: readonly PaymentType[]): string {
    return PAYMENT_TYPES.filter(type => types.includes(type)).map(paymentSearchParam).join(',')
}

/** Lowercase lookup for the fixed words, so `?type=Doctor` still works. */
export function parseFixedWord<T extends string>(raw: string | undefined, guard: (value: unknown) => value is T):
T | undefined {
    const value = raw?.toLowerCase()
    return guard(value) ? value : undefined
}
