import { PAYMENT_TYPES } from '@findadoc/utils'
import { paymentTypeLabel } from './paymentOptions'
import {
    DOCTOR_GENDER,
    INSURANCE_FILTER,
    PROFESSIONAL_TYPE,
    type DoctorGender,
    type InsuranceFilter,
    type ProfessionalType
} from './searchMoreFilters'

type Translate = (key: string) => string

export interface FilterOption {
    /** `''` is "Any". */
    value: string
    label: string
}

// Literal t() calls, so i18n/cleanUnusedLocaleKeys.js sees each key as used.

/** Any, doctor (医師), dentist (歯科医師). */
export function professionalTypeOptions(t: Translate): FilterOption[] {
    return [
        { value: '', label: t('search.moreFiltersAny') },
        { value: PROFESSIONAL_TYPE.DOCTOR, label: t('search.typeDoctor') },
        { value: PROFESSIONAL_TYPE.DENTIST, label: t('search.typeDentist') }
    ]
}

export function genderOptions(t: Translate): FilterOption[] {
    return [
        { value: '', label: t('search.moreFiltersAny') },
        { value: DOCTOR_GENDER.FEMALE, label: t('search.genderFemale') },
        { value: DOCTOR_GENDER.MALE, label: t('search.genderMale') }
    ]
}

export function insuranceOptions(t: Translate): FilterOption[] {
    return [
        { value: '', label: t('search.moreFiltersAny') },
        { value: INSURANCE_FILTER.ACCEPTED, label: t('search.insuranceAccepted') },
        { value: INSURANCE_FILTER.SELF_PAY, label: t('search.insuranceSelfPay') }
    ]
}

/** Payment types in the clinic page's order. None picked is "Any". */
export function paymentFilterOptions(t: Translate): FilterOption[] {
    return PAYMENT_TYPES.map(type => ({ value: type, label: paymentTypeLabel(type, t) }))
}

/** The removable chip under the bar names the filter on its own: "Dentists", "Female doctors". */
export function professionalTypeChipLabel(type: ProfessionalType, t: Translate): string {
    return type === PROFESSIONAL_TYPE.DOCTOR ? t('search.chipDoctors') : t('search.chipDentists')
}

export function genderChipLabel(gender: DoctorGender, t: Translate): string {
    return gender === DOCTOR_GENDER.FEMALE ? t('search.chipFemaleDoctors') : t('search.chipMaleDoctors')
}

export function insuranceChipLabel(insurance: InsuranceFilter, t: Translate): string {
    return insurance === INSURANCE_FILTER.ACCEPTED ? t('search.chipInsuranceAccepted') : t('search.chipSelfPay')
}
