import * as gqlTypes from '@findadoc/graphql'
import { SUBMISSION_KIND, SUBMISSION_STATUS, type HpsTable, type FacilitiesTable, type SubmissionsTable } from '../typeDefs/kyselyTypes.js'
import { facilityCorrectionFromColumns } from '../corrections/facilityCorrection.js'
import { isPublishedLocale, uniqueLocales } from '../languages/publishedLocales.js'
import type { Insertable, Selectable } from 'kysely'
import {
    cleanAdditionalInfo,
    normalizeCareServices,
    normalizeOpeningHours,
    normalizePaymentOptions
} from '@findadoc/utils'
import type { FacilityParent, ProfessionalParent } from '../typeDefs/resolverParents.js'
import { isGender } from '../validation/validationHealthcareProfessional.js'

function toLicenseReview(value: string | null | undefined): gqlTypes.LicenseReviewStatus | null {
    if (value === gqlTypes.LicenseReviewStatus.NeedsReview || value === gqlTypes.LicenseReviewStatus.Confirmed) {
        return value
    }

    return null
}

function toNameReview(value: string | null | undefined): gqlTypes.NameReviewStatus | null {
    if (value === gqlTypes.NameReviewStatus.NeedsReview || value === gqlTypes.NameReviewStatus.Confirmed) {
        return value
    }

    return null
}

/** A stored gender outside the four values reads as UNKNOWN; the CHECK constraint keeps that from happening (#224). */
function toGender(value: string | null | undefined): gqlTypes.Gender {
    return isGender(value) ? value : gqlTypes.Gender.Unknown
}

function toPrimaryLicense(value: string | null | undefined): gqlTypes.Degree | null {
    if (value && (Object.values(gqlTypes.Degree) as string[]).includes(value)) {
        return value as gqlTypes.Degree
    }

    return null
}

// ==== HEALTHCARE PROFESSIONAL MAPPERS ====
// Rows from Kysely are plain objects, so a mapper returns them to GraphQL without copying.

/**
 * Maps an hps row to the GraphQL HealthcareProfessional.
 * The `facilityIds` field resolver loads its facility ids.
 */
export function professionalFromRow(row: Selectable<HpsTable>): ProfessionalParent {
    return {
        id: row.id,
        names: row.names ?? [],
        degrees: row.degrees ?? [],
        primaryLicense: toPrimaryLicense(row.primary_license),
        additionalCredentials: row.additional_credentials ?? [],
        licenseReview: toLicenseReview(row.license_review),
        licenseRecommendation: row.license_recommendation ?? null,
        nameReview: toNameReview(row.name_review),
        gender: toGender(row.gender),
        spokenLanguages: row.spoken_languages ?? [],
        specialties: row.specialties ?? [],
        createdDate: row.created_date,
        updatedDate: row.updated_date,
        additionalInfoForPatients: row.additional_info_for_patients ?? null,
        ...archiveFields(row)
    }
}

/** A professional with facility ids the caller already has, such as a mutation result or an audit log value. */
export function professionalWithFacilityIds(
    row: Selectable<HpsTable>,
    facilityIds: string[]
): gqlTypes.HealthcareProfessional {
    return { ...professionalFromRow(row), facilityIds }
}

// ==== FACILITIES MAPPERS ====

/**
 * Maps a facilities row to the GraphQL Facility.
 * The `healthcareProfessionalIds` field resolver loads its professional ids.
 */
export function facilityFromRow(row: Selectable<FacilitiesTable>): FacilityParent {
    return {
        id: row.id,
        nameEn: row.name_en,
        nameJa: row.name_ja,
        contact: row.contact,
        mapLatitude: row.map_latitude,
        mapLongitude: row.map_longitude,
        online: row.online,
        createdDate: row.created_date,
        updatedDate: row.updated_date,
        ...paymentOptionFields(row),
        ...supportedLanguageFields(row),
        careServices: normalizeCareServices(row.care_services),
        ...japaneseInsuranceFields(row),
        ...visitorInfoFields(row),
        ...facilityLocationFields(row),
        ...archiveFields(row),
        ...hiddenFields(row)
    }
}

/**
 * When and why a moderator hid the facility. The reason is a moderator note: the hiddenReason
 * field resolver hides it from anyone who cannot edit facilities.
 */
export function hiddenFields(row: {
    hidden_at?: string | null
    hidden_reason?: string | null
}): { hiddenAt: string | null, hiddenReason: string | null } {
    return {
        hiddenAt: row.hidden_at ?? null,
        hiddenReason: row.hidden_at ? row.hidden_reason ?? null : null
    }
}

/**
 * When and why a moderator archived the row. The reason is a moderator note: the
 * archivedReason field resolver hides it from anyone who cannot edit the record.
 */
export function archiveFields(row: {
    archived_at?: string | null
    archived_reason?: string | null
}): { archivedAt: string | null, archivedReason: string | null } {
    return {
        archivedAt: row.archived_at ?? null,
        archivedReason: row.archived_at ? row.archived_reason ?? null : null
    }
}

/** A facility with professional ids the caller already has, such as a mutation result or an audit log value. */
export function facilityWithProfessionalIds(
    row: Selectable<FacilitiesTable>,
    healthcareProfessionalIds: string[]
): FacilityParent & Pick<gqlTypes.Facility, 'healthcareProfessionalIds'> {
    return { ...facilityFromRow(row), healthcareProfessionalIds }
}

export function paymentOptionFields(row: {
    payment_options?: unknown
}): Pick<gqlTypes.Facility, 'paymentOptions'> {
    let stored = row.payment_options

    if (typeof stored === 'string') {
        try {
            stored = JSON.parse(stored)
        } catch {
            stored = []
        }
    }

    // Only known types and controlled brands reach a reader (#20). Empty is unknown.
    return {
        paymentOptions: normalizePaymentOptions(stored)
    }
}

export function supportedLanguageFields(row: {
    supported_languages?: unknown
}): Pick<gqlTypes.Facility, 'supportedLanguages'> {
    const stored = Array.isArray(row.supported_languages)
        ? row.supported_languages.filter((language): language is gqlTypes.Locale => typeof language === 'string')
        : []

    return {
        supportedLanguages: uniqueLocales(stored).filter(isPublishedLocale) as gqlTypes.Locale[]
    }
}

/**
 * Opening hours and the bilingual visitor note (#294). Only valid blocks reach a reader, in day
 * order. A note is shown only when both languages are stored, which the database also enforces.
 */
export function visitorInfoFields(row: {
    opening_hours?: unknown
    additional_info_en?: string | null
    additional_info_ja?: string | null
}): Pick<gqlTypes.Facility, 'openingHours' | 'additionalInfoEn' | 'additionalInfoJa'> {
    const en = cleanAdditionalInfo(row.additional_info_en)
    const ja = cleanAdditionalInfo(row.additional_info_ja)
    const bothLanguages = en !== null && ja !== null

    return {
        openingHours: normalizeOpeningHours(row.opening_hours),
        additionalInfoEn: bothLanguages ? en : null,
        additionalInfoJa: bothLanguages ? ja : null
    }
}

/** Unknown stays null. An unexpected stored value is treated as unknown. */
export function japaneseInsuranceFields(row: {
    japanese_insurance?: string | null
    japanese_insurance_source?: string | null
}): Pick<gqlTypes.Facility, 'japaneseInsurance' | 'japaneseInsuranceSource'> {
    const value = (Object.values(gqlTypes.JapaneseInsurance) as string[]).includes(row.japanese_insurance ?? '')
        ? row.japanese_insurance as gqlTypes.JapaneseInsurance
        : null

    return {
        japaneseInsurance: value,
        japaneseInsuranceSource: value === null ? null : (row.japanese_insurance_source ?? null)
    }
}

export function facilityLocationFields(row: {
    city_id?: string | null
    google_place_id?: string | null
    source?: string | null
    verification_status?: string | null
}): Pick<gqlTypes.Facility, 'cityId' | 'googlePlaceId' | 'source' | 'verificationStatus'> {
    return {
        cityId: row.city_id ?? null,
        googlePlaceId: row.google_place_id ?? null,
        source: (row.source ?? null) as gqlTypes.FacilitySource | null,
        verificationStatus: (row.verification_status
            ?? gqlTypes.FacilityVerificationStatus.UnverifiedLocation) as gqlTypes.FacilityVerificationStatus
    }
}

// ==== SUBMISSIONS MAPPERS ====

/** The Contact of a stored contact input. googleMapsUrl is non-null in GraphQL, so a missing one reads as ''. */
function contactFromStored(contact: gqlTypes.ContactInput): gqlTypes.Contact {
    return {
        phone: contact.phone,
        email: contact.email ?? null,
        website: contact.website ?? null,
        googleMapsUrl: contact.googleMapsUrl ?? '',
        address: contact.address ?? null
    }
}

/** facility_partial holds the facility input a moderator saved; Submission.facility shows its public fields. */
function facilitySubmissionFromStored(stored: gqlTypes.CreateFacilityInput): gqlTypes.FacilitySubmission {
    return {
        nameEn: stored.nameEn,
        nameJa: stored.nameJa,
        contact: contactFromStored(stored.contact),
        mapLatitude: stored.mapLatitude ?? null,
        mapLongitude: stored.mapLongitude ?? null,
        online: stored.online ?? null,
        cityId: stored.cityId ?? null,
        healthcareProfessionalIds: stored.healthcareProfessionalIds ?? []
    }
}

/** healthcare_professionals_partial holds professional inputs. spokenLanguages is non-null in GraphQL. */
function professionalSubmissionFromStored(
    stored: gqlTypes.CreateHealthcareProfessionalInput
): gqlTypes.HealthcareProfessionalSubmission {
    return {
        names: stored.names,
        facilityIds: stored.facilityIds,
        spokenLanguages: stored.spokenLanguages ?? [],
        degrees: stored.degrees ?? null,
        specialties: stored.specialties ?? null,
        gender: stored.gender ?? null,
        additionalInfoForPatients: stored.additionalInfoForPatients ?? null
    }
}

/** Maps a submissions row to the GraphQL Submission. The three status flags come from `status`. */
export function submissionFromRow(row: Selectable<SubmissionsTable>): gqlTypes.Submission {
    const isCorrection = row.kind === SUBMISSION_KIND.CORRECTION

    return {
        id: row.id,
        // Nullable in the table and non-null in GraphQL. A correction stores none of them (#22).
        googleMapsUrl: row.google_maps_url ?? '',
        healthcareProfessionalName: row.healthcare_professional_name ?? '',
        spokenLanguages: row.spoken_languages ?? [],
        facility: row.facility_partial ? facilitySubmissionFromStored(row.facility_partial) : undefined,
        healthcareProfessionals: (row.healthcare_professionals_partial ?? []).map(professionalSubmissionFromStored),
        isUnderReview: row.status === SUBMISSION_STATUS.UNDER_REVIEW,
        isApproved: row.status === SUBMISSION_STATUS.APPROVED,
        isRejected: row.status === SUBMISSION_STATUS.REJECTED,
        createdDate: row.created_date,
        updatedDate: row.updated_date,
        notes: row.notes ?? undefined,
        facilityId: row.facilities_id,
        healthcareProfessionalId: row.hps_id,
        kind: isCorrection ? gqlTypes.SubmissionKind.Correction : gqlTypes.SubmissionKind.Listing,
        // The database requires facilities_id on a correction. The check keeps the type honest.
        correction: isCorrection && row.facilities_id !== null
            ? facilityCorrectionFromColumns({
                facilityId: row.facilities_id,
                reasons: row.correction_reasons,
                changes: row.correction_changes,
                reporterRelation: row.reporter_relation,
                duplicateListingUrl: row.duplicate_listing_url
            })
            : null
    }
}

/** The insert row for a new, pending submission. */
export function submissionInsertRow(input: gqlTypes.CreateSubmissionInput): Insertable<SubmissionsTable> {
    return {
        status: SUBMISSION_STATUS.PENDING,
        google_maps_url: input.googleMapsUrl ?? '',
        healthcare_professional_name: input.healthcareProfessionalName ?? '',
        spoken_languages: (input.spokenLanguages ?? []) as gqlTypes.Locale[],
        facility_partial: null,
        healthcare_professionals_partial: null,
        hps_id: null,
        facilities_id: input.facilityId ?? null,
        notes: input.notes ?? null,
        created_date: new Date().toISOString(),
        updated_date: new Date().toISOString()
    }
}
