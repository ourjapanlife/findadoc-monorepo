import { PAYMENT_TYPES } from '@findadoc/utils'
import { paymentTypeLabel } from '@findadoc/web-base/utils/paymentOptions'
import {
    DOCTOR_GENDER,
    INSURANCE_FILTER,
    PROFESSIONAL_TYPE,
    type DoctorGender,
    type InsuranceFilter,
    type ProfessionalType
} from '@findadoc/web-base/utils/searchMoreFilters'
import { OPEN_TIME, type OpenTime } from '@findadoc/web-base/utils/searchOpenTime'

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

/** Open now (the default), weekends, public holidays, all clinics. Each orders the list and hides none. */
export function openTimeOptions(t: Translate): FilterOption[] {
    return [
        { value: OPEN_TIME.OPEN_NOW, label: t('search.openNow') },
        { value: OPEN_TIME.WEEKENDS, label: t('search.openWeekends') },
        { value: OPEN_TIME.HOLIDAYS, label: t('search.openHolidays') },
        { value: OPEN_TIME.ALL, label: t('search.openAll') }
    ]
}

/** The chip for a picked open time, or undefined for the default and for all clinics. */
export function openTimeChipLabel(openTime: OpenTime, t: Translate): string | undefined {
    if (openTime === OPEN_TIME.WEEKENDS) return t('search.openWeekendsChip')
    if (openTime === OPEN_TIME.HOLIDAYS) return t('search.openHolidaysChip')
    return undefined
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
