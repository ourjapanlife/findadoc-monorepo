import * as gqlTypes from '@findadoc/graphql'
import {
    cleanAdditionalInfo,
    normalizeCareServices,
    normalizeOpeningHours,
    normalizePaymentOptions
} from '@findadoc/utils'
import { db } from '../kyselyClient.js'
import { ErrorCode, Result } from '../result.js'
import { logger, errorLogFields } from '../logger.js'
import { createAuditLog } from './auditLogServiceSupabase.js'
import {
    hasUsableMapPin,
    validateIdInput,
    validateCreateFacilityInput,
    validateFacilitiesSearchInput,
    validateUpdateFacilityInput
} from '../validation/validateFacility.js'
import { facilityFromRow, facilityWithProfessionalIds } from '../services/mappersEntityService.js'
import { uniqueLocales } from '../languages/publishedLocales.js'
import { asJsonb } from '../../utils/dbUtils.js'
import { prefectureTranslations, resolvePrefectureKey } from '../../utils/japanesePrefectures.js'
import { likeContainsPattern, listQueryValue } from '../search/listQuery.js'
import { nameQueryWords, professionalNameMatches } from '../search/nameSearch.js'
import { databaseOrderColumn, FACILITY_ORDER_COLUMNS } from '../search/orderColumn.js'
import {
    isCityRecordId,
    resolveFacilityPublication,
    resolveOnlineFacilityStatus,
    verificationStatusForUpdate
} from './facilityPublication.js'
import { isAcceptedUpdatePhone, phoneForStorage } from '../validation/validatePhone.js'
import { isAcceptedUpdateWebsite } from '../validation/validateWebsite.js'
import { cityExists, findCityBySlug } from './cityService.js'
import { FacilitySource } from '@findadoc/graphql'
import { matchingFacilityId } from '../places/facilityMapsMatch.js'
import { allowBookingCall } from '../booking/rateLimits.js'
import { canonicalMapsFields, isShortMapsUrl, previewTargetFromMapsUrl, resolveMapsPlace } from '../places/mapsLink.js'
import { sql, type Selectable, type SelectQueryBuilder, type Transaction } from 'kysely'
import type { Database, FacilitiesTable } from '../typeDefs/kyselyTypes.js'
import type { FacilityParent } from '../typeDefs/resolverParents.js'

function invalidCityId(): Result<FacilityParent> {
    return {
        data: {} as gqlTypes.Facility,
        hasErrors: true,
        errors: [{
            field: 'cityId',
            errorCode: ErrorCode.INVALID_INPUT,
            httpStatus: 400
        }]
    }
}

/**
 * A facility with a street address must name its Google place. The database
 * enforces the same rule (facilities_place_id_required); this returns the code the
 * moderation form can explain instead of a constraint error.
 */
export function placeIdRequired<T = FacilityParent>(): Result<T> {
    return {
        data: {} as T,
        hasErrors: true,
        errors: [{
            field: 'googlePlaceId',
            errorCode: ErrorCode.PLACE_ID_REQUIRED,
            httpStatus: 400
        }]
    }
}

/** An expected refusal from updateFacilityInTransaction. result is what the service returns. */
export class FacilityUpdateRejected extends Error {
    constructor(readonly result: Result<FacilityParent>) {
        super('Facility update rejected')
    }
}

function blankAddress(): gqlTypes.PhysicalAddressInput {
    return {
        postalCode: '',
        prefectureEn: '',
        cityEn: '',
        addressLine1En: '',
        addressLine2En: '',
        prefectureJa: '',
        cityJa: '',
        addressLine1Ja: '',
        addressLine2Ja: ''
    }
}

/** Every address field without the spaces around it, which showed on pages. Null stays null. */
function trimmedAddress(
    address: gqlTypes.PhysicalAddressInput | null | undefined
): gqlTypes.PhysicalAddressInput | null | undefined {
    if (!address) {
        return address
    }
    return {
        postalCode: address.postalCode.trim(),
        prefectureEn: address.prefectureEn.trim(),
        cityEn: address.cityEn.trim(),
        addressLine1En: address.addressLine1En.trim(),
        addressLine2En: address.addressLine2En.trim(),
        prefectureJa: address.prefectureJa.trim(),
        cityJa: address.cityJa.trim(),
        addressLine1Ja: address.addressLine1Ja.trim(),
        addressLine2Ja: address.addressLine2Ja.trim()
    }
}

/** Maps a stored Contact address into ContactInput shape. Null stays null. */
export function addressInputFromStored(
    address: gqlTypes.PhysicalAddress | gqlTypes.PhysicalAddressInput | null | undefined
): gqlTypes.PhysicalAddressInput | null | undefined {
    if (address === undefined) {
        return undefined
    }
    if (address === null) {
        return null
    }
    return {
        postalCode: address.postalCode ?? '',
        prefectureEn: address.prefectureEn ?? '',
        cityEn: address.cityEn ?? '',
        addressLine1En: address.addressLine1En ?? '',
        addressLine2En: address.addressLine2En ?? '',
        prefectureJa: address.prefectureJa ?? '',
        cityJa: address.cityJa ?? '',
        addressLine1Ja: address.addressLine1Ja ?? '',
        addressLine2Ja: address.addressLine2Ja ?? ''
    }
}

type JsonRecord = Record<string, unknown>

function jsonRecord(value: unknown): JsonRecord | null {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
        ? Object.fromEntries(Object.entries(value))
        : null
}

function storedText(record: JsonRecord, key: string): string {
    const value = record[key]
    return typeof value === 'string' ? value : ''
}

function storedAddressInput(address: JsonRecord): gqlTypes.PhysicalAddressInput {
    return {
        postalCode: storedText(address, 'postalCode'),
        prefectureEn: storedText(address, 'prefectureEn'),
        cityEn: storedText(address, 'cityEn'),
        addressLine1En: storedText(address, 'addressLine1En'),
        addressLine2En: storedText(address, 'addressLine2En'),
        prefectureJa: storedText(address, 'prefectureJa'),
        cityJa: storedText(address, 'cityJa'),
        addressLine1Ja: storedText(address, 'addressLine1Ja'),
        addressLine2Ja: storedText(address, 'addressLine2Ja')
    }
}

/**
 * Reads the `facilities.contact` JSON with a check instead of a cast. A text field that is
 * missing or not a string reads as ''. A missing address stays undefined and a null address
 * stays null, as `contactForStorage` expects. Anything that is not an object reads as null.
 */
export function storedContactInput(contact: unknown): gqlTypes.ContactInput | null {
    const record = jsonRecord(contact)
    if (record === null) {
        return null
    }
    const addressRecord = jsonRecord(record.address)
    let address: gqlTypes.PhysicalAddressInput | null | undefined
    if (addressRecord !== null) {
        address = storedAddressInput(addressRecord)
    } else if (record.address === null) {
        address = null
    }

    return {
        phone: storedText(record, 'phone'),
        email: storedText(record, 'email'),
        website: storedText(record, 'website'),
        googleMapsUrl: storedText(record, 'googleMapsUrl'),
        address
    }
}

/**
 * Normal facilities store a full address. An online facility keeps phone and
 * stores address as null; Maps URL becomes empty.
 * An omitted address becomes a blank shape; an explicit null stays null.
 */
export function contactForStorage(
    contact: gqlTypes.ContactInput,
    options: { clearLocation: boolean }
): gqlTypes.ContactInput {
    if (options.clearLocation) {
        return {
            phone: phoneForStorage(contact.phone),
            email: (contact.email ?? '').trim(),
            website: (contact.website ?? '').trim(),
            googleMapsUrl: '',
            address: null
        }
    }
    return {
        phone: phoneForStorage(contact.phone),
        email: (contact.email ?? '').trim(),
        website: (contact.website ?? '').trim(),
        googleMapsUrl: (contact.googleMapsUrl ?? '').trim(),
        address: contact.address === undefined ? blankAddress() : trimmedAddress(contact.address)
    }
}

/**
 * Merges a contact update with the stored contact so omitted email, website, address,
 * and Maps URL are not wiped on a phone-only (or similar) patch. The moderation form
 * sends email and website only when they change, so an address edit omits them.
 */
export function contactUpdateForStorage(
    contact: gqlTypes.ContactInput,
    existingContact: gqlTypes.ContactInput | gqlTypes.Contact | undefined,
    options: { clearLocation: boolean }
): gqlTypes.ContactInput {
    const merged: gqlTypes.ContactInput = {
        ...contact,
        email: contact.email !== undefined
            ? contact.email
            : (existingContact?.email ?? ''),
        website: contact.website !== undefined
            ? contact.website
            : (existingContact?.website ?? ''),
        address: contact.address !== undefined
            ? contact.address
            : addressInputFromStored(existingContact?.address),
        googleMapsUrl: contact.googleMapsUrl !== undefined
            ? contact.googleMapsUrl
            : (existingContact?.googleMapsUrl ?? '')
    }
    return contactForStorage(merged, options)
}

/**
 * Normalizes facility contact before writing facility_partial so Contact.googleMapsUrl
 * (non-null in GraphQL) and address shape are always present when read back.
 */
export function facilityPartialForStorage(
    facility: gqlTypes.CreateFacilityInput | null | undefined
): gqlTypes.CreateFacilityInput | null {
    if (facility === undefined || facility === null) {
        return null
    }
    return {
        ...facility,
        contact: contactForStorage(facility.contact, {
            clearLocation: facility.online === true
        })
    }
}

/**
 * Builds a partial update patch for Facility rows.
 * When online becomes true, address, city, map, and place id are cleared.
 * Pass existingContact when contact is not in the update so phone is preserved.
 * An omitted email, website, address, or Maps URL on a contact update keeps the stored value.
 */
export function buildFacilityUpdatePatch(
    fields: Partial<gqlTypes.UpdateFacilityInput>,
    existingContact?: gqlTypes.ContactInput | gqlTypes.Contact
) {
    const updatePatch: Record<string, unknown> = {}
    const becomingOnline = fields.online === true

    // Names are stored without surrounding spaces, which would show in titles and Maps searches.
    if (fields.nameEn !== undefined) {
        updatePatch.name_en = typeof fields.nameEn === 'string' ? fields.nameEn.trim() : fields.nameEn
    }
    if (fields.nameJa !== undefined) {
        updatePatch.name_ja = typeof fields.nameJa === 'string' ? fields.nameJa.trim() : fields.nameJa
    }
    if (fields.contact !== undefined && fields.contact !== null) {
        updatePatch.contact = contactUpdateForStorage(
            fields.contact,
            existingContact,
            { clearLocation: becomingOnline }
        )
    } else if (becomingOnline && existingContact) {
        updatePatch.contact = contactForStorage(
            {
                phone: existingContact.phone,
                email: existingContact.email ?? '',
                website: existingContact.website ?? '',
                googleMapsUrl: existingContact.googleMapsUrl ?? '',
                address: addressInputFromStored(existingContact.address) ?? blankAddress()
            },
            { clearLocation: true }
        )
    }
    if (becomingOnline) {
        updatePatch.map_latitude = null
        updatePatch.map_longitude = null
        updatePatch.city_id = null
        updatePatch.verification_status = 'UNVERIFIED_LOCATION'
        updatePatch.google_place_id = null
    } else {
        if (fields.mapLatitude !== undefined) {
            updatePatch.map_latitude = fields.mapLatitude
        }
        if (fields.mapLongitude !== undefined) {
            updatePatch.map_longitude = fields.mapLongitude
        }
        if (fields.cityId !== undefined) {
            updatePatch.city_id = fields.cityId
        }
        if (fields.verificationStatus !== undefined) {
            updatePatch.verification_status = fields.verificationStatus
        }
        if (fields.googlePlaceId !== undefined) {
            updatePatch.google_place_id = fields.googlePlaceId?.trim()
                ? fields.googlePlaceId.trim()
                : null
        }
    }
    if (fields.paymentOptions !== undefined) {
        updatePatch.payment_options = JSON.stringify(normalizePaymentOptions(fields.paymentOptions))
    }
    if (fields.source !== undefined) {
        updatePatch.source = fields.source
    }
    if (fields.supportedLanguages !== undefined) {
        updatePatch.supported_languages = JSON.stringify(uniqueLocales(fields.supportedLanguages ?? []))
    }
    if (fields.careServices !== undefined) {
        updatePatch.care_services = JSON.stringify(normalizeCareServices(fields.careServices ?? []))
    }
    if (fields.japaneseInsurance !== undefined) {
        updatePatch.japanese_insurance = fields.japaneseInsurance ?? null
        // The note explains a self-pay-only clinic. Any other answer drops it.
        updatePatch.japanese_insurance_source = fields.japaneseInsurance === gqlTypes.JapaneseInsurance.NotAccepted
            ? fields.japaneseInsuranceSource?.trim() || null
            : null
    }
    if (fields.openingHours !== undefined) {
        updatePatch.opening_hours = JSON.stringify(normalizeOpeningHours(fields.openingHours ?? []))
    }
    // Validation sends the two notes together. Blank in both clears the note.
    if (fields.additionalInfoEn !== undefined || fields.additionalInfoJa !== undefined) {
        updatePatch.additional_info_en = cleanAdditionalInfo(fields.additionalInfoEn)
        updatePatch.additional_info_ja = cleanAdditionalInfo(fields.additionalInfoJa)
    }
    if (fields.online !== undefined) {
        updatePatch.online = fields.online === true
    }
    updatePatch.updated_date = new Date().toISOString()

    return updatePatch
}

/**
 * Applies the facility search filters to a facilities query.
 * Search and count use the same filters.
 *
 * @param query - The base facilities query.
 * @param filters - The facility search filters from GraphQL input.
 * @returns The query with the filters applied.
 */
export function applyFacilityFilters<O>(
  query: SelectQueryBuilder<Database, 'facilities', O>,
  filters: gqlTypes.FacilitySearchFilters,
  options: HiddenReadOptions = {}
): SelectQueryBuilder<Database, 'facilities', O> {
    let filtered = applyFacilityHiddenFilter(applyFacilityArchiveFilter(query, filters.archive), options)

    // Text filters (case-insensitive contains). % and _ in a name match themselves.
    const nameEn = listQueryValue(filters.nameEn)
    if (nameEn) {
        filtered = filtered.where('facilities.name_en', 'ilike', likeContainsPattern(nameEn))
    }
    const nameJa = listQueryValue(filters.nameJa)
    if (nameJa) {
        filtered = filtered.where('facilities.name_ja', 'ilike', likeContainsPattern(nameJa))
    }
    const queryText = listQueryValue(filters.query)
    if (queryText) {
        filtered = filtered.where('facilities.search_text', 'ilike', likeContainsPattern(queryText))
    }

    // Prefecture: match the canonical key on the English side (any casing) or the Japanese name.
    // Validation has already rejected unknown prefectures.
    const prefectureKey = filters.prefecture ? resolvePrefectureKey(filters.prefecture) : undefined

    if (prefectureKey) {
        filtered = filtered.where(eb => eb.or([
            eb(sql<string>`facilities.contact->'address'->>'prefectureEn'`, 'ilike', prefectureKey),
            eb(sql<string>`facilities.contact->'address'->>'prefectureJa'`, '=', prefectureTranslations[prefectureKey])
        ]))
    }

    // A specialty or professional-name filter needs one linked active professional who matches
    // every specialty and name filter. With a specialty, that professional must also speak every
    // requested language. Language-only search is an id subset instead, so a facility language
    // can match when there is no professional.
    const throughProfessional = matchesThroughProfessional(filters)
    const nameWords = nameQueryWords(listQueryValue(filters.healthcareProfessionalName) ?? '')

    if (throughProfessional || nameWords.length > 0) {
        const specialties = filters.specialties ?? []
        const spokenLanguages = throughProfessional ? filters.spokenLanguages ?? [] : []

        filtered = filtered.where(eb => eb.exists(
            eb.selectFrom('hps_facilities')
                .innerJoin('hps', 'hps.id', 'hps_facilities.hps_id')
                .select('hps.id')
                .whereRef('hps_facilities.facilities_id', '=', 'facilities.id')
                .where('hps.archived_at', 'is', null)
                .$if(specialties.length > 0, professionals =>
                    professionals.where('hps.specialties', '@>', asJsonb(specialties)))
                .$if(spokenLanguages.length > 0, professionals =>
                    professionals.where('hps.spoken_languages', '@>', asJsonb(spokenLanguages)))
                .$if(nameWords.length > 0, professionals => professionals.where('hps.id', 'in', eb
                    .selectFrom('hps')
                    .select('hps.id')
                    .where(named => professionalNameMatches(named, nameWords))))
        ))
    }

    return filtered
}

/**
 * Keeps the facilities the archive filter asks for. Unset is ACTIVE, so a public read never
 * sees an archived facility; the resolver only lets moderators ask for ARCHIVED or ALL.
 */
export function applyFacilityArchiveFilter<O>(
    query: SelectQueryBuilder<Database, 'facilities', O>,
    archive: gqlTypes.ArchiveFilter | null | undefined
): SelectQueryBuilder<Database, 'facilities', O> {
    if (archive === gqlTypes.ArchiveFilter.All) {
        return query
    }

    return archive === gqlTypes.ArchiveFilter.Archived
        ? query.where('facilities.archived_at', 'is not', null)
        : query.where('facilities.archived_at', 'is', null)
}

/**
 * Whether a read by id or by place may return an archived or hidden facility. Only moderators may.
 * A hidden facility follows the same rule as an archived one in these reads.
 */
export type ArchivedReadOptions = { includeArchived?: boolean }

/** Whether a list may include hidden facilities. Only moderators' lists do. */
export type HiddenReadOptions = { includeHidden?: boolean }

/**
 * Leaves hidden facilities out of a public list. A moderator's list keeps them, so the
 * moderation table can show them with a Hidden badge.
 */
export function applyFacilityHiddenFilter<O>(
    query: SelectQueryBuilder<Database, 'facilities', O>,
    options: HiddenReadOptions
): SelectQueryBuilder<Database, 'facilities', O> {
    return options.includeHidden === true ? query : query.where('facilities.hidden_at', 'is', null)
}

/** Specialty search stays on one professional. Language-only search does not. */
export function matchesThroughProfessional(filters: gqlTypes.FacilitySearchFilters): boolean {
    return !!filters.specialties?.length
}

/**
 * The facility that already stores this Google place id, or null when none does.
 * An invalid id is not a match.
 */
export async function getFacilityByGooglePlaceId(
    placeId: string,
    options: ArchivedReadOptions = {}
): Promise<Result<FacilityParent | null>> {
    if (!/^[A-Za-z0-9_-]{8,}$/.test(placeId)) {
        return { data: null, hasErrors: false }
    }

    try {
        const match = await db
            .selectFrom('facilities')
            .select('id')
            .where('google_place_id', '=', placeId)
            .$if(options.includeArchived !== true, query => query
                .where('archived_at', 'is', null)
                .where('hidden_at', 'is', null))
            // An active clinic with this id wins over an archived one.
            .orderBy(eb => eb('archived_at', 'is not', null))
            .orderBy('updated_date', 'desc')
            .limit(1)
            .executeTakeFirst()

        if (!match) {
            return { data: null, hasErrors: false }
        }

        const facility = await getFacilityById(match.id, options)
        if (facility.hasErrors) {
            return { data: null, hasErrors: true, errors: facility.errors }
        }

        return { data: facility.data, hasErrors: false }
    } catch (error) {
        logger.error('ERROR: Error retrieving facility by place id', errorLogFields(error))
        return {
            data: null,
            hasErrors: true,
            errors: [{
                field: 'facilityByGooglePlaceId',
                errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
                httpStatus: 500
            }]
        }
    }
}

/**
 * The clinic a Maps link already is.
 * A short iPhone link is opened once and read as a place id. When that id is not stored yet,
 * the clinic name inside the link is the same check, and a pin within 80 meters only for a link with no name.
 */
export async function getFacilityMatchingMapsUrl(
    url: string,
    options: ArchivedReadOptions & { shortLinkBudgetIp?: string } = {}
): Promise<Result<FacilityParent | null>> {
    const trimmed = url.trim()
    if (!trimmed || trimmed.length > 2000) {
        return { data: null, hasErrors: false }
    }

    // Opening a short link is an outbound fetch. Over the caller's budget the check is refused,
    // not answered "no match", so the form cannot take a duplicate for a new clinic.
    const isShortLink = isShortMapsUrl(trimmed)
    if (isShortLink && options.shortLinkBudgetIp !== undefined
        && !allowBookingCall('mapsLink', options.shortLinkBudgetIp)) {
        logger.warn('facilityMatchingMapsUrl refused a short link because the lookup limit was reached')
        return {
            data: null,
            hasErrors: true,
            errors: [{ field: 'url', errorCode: ErrorCode.TOO_MANY_REQUESTS, httpStatus: 429 }]
        }
    }

    try {
        const target = isShortLink
            ? await resolveMapsPlace(trimmed)
            : previewTargetFromMapsUrl(trimmed)
        if (!target) {
            return { data: null, hasErrors: false }
        }

        // Match against archived and hidden clinics too, then hide that match from the public.
        // Otherwise its exact place id, or its name in a name-and-pin conflict, falls through to another clinic.
        const hideArchived = options.includeArchived !== true

        if (target.placeId) {
            const byPlace = await getFacilityByGooglePlaceId(target.placeId, { includeArchived: true })
            if (byPlace.hasErrors) {
                return byPlace
            }
            if (byPlace.data) {
                const offList = hideArchived && (byPlace.data.archivedAt !== null || byPlace.data.hiddenAt !== null)
                return { data: offList ? null : byPlace.data, hasErrors: false }
            }
        }

        const rows = await db
            .selectFrom('facilities')
            .select(['id', 'name_en', 'name_ja', 'map_latitude', 'map_longitude', 'archived_at', 'hidden_at'])
            .execute()
        const matchId = matchingFacilityId(target, rows.map(row => ({
            id: row.id,
            nameEn: row.name_en,
            nameJa: row.name_ja,
            latitude: row.map_latitude,
            longitude: row.map_longitude
        })))
        const matchedRow = rows.find(row => row.id === matchId)
        if (matchedRow === undefined
            || (hideArchived && (matchedRow.archived_at !== null || matchedRow.hidden_at !== null))) {
            return { data: null, hasErrors: false }
        }

        const facility = await getFacilityById(matchedRow.id, options)
        if (facility.hasErrors) {
            return { data: null, hasErrors: true, errors: facility.errors }
        }
        return { data: facility.data, hasErrors: false }
    } catch (error) {
        logger.error('ERROR: Error matching facility from maps url', errorLogFields(error))
        return {
            data: null,
            hasErrors: true,
            errors: [{
                field: 'facilityMatchingMapsUrl',
                errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
                httpStatus: 500
            }]
        }
    }
}

export async function contactWithCanonicalMapsUrl<T extends { googleMapsUrl?: string | null }>(
    contact: T
): Promise<{ contact: T & { googleMapsUrl: string }, placeId: string | null }> {
    const maps = await canonicalMapsFields(contact.googleMapsUrl ?? '')
    return {
        contact: { ...contact, googleMapsUrl: maps.url },
        placeId: maps.placeId
    }
}

/**
 * Gets the Facility from the database that matches on the id.
 * An archived or hidden facility is NOT_FOUND, like a deleted one, unless includeArchived is set for a moderator.
 * A test clinic is the exception: it is hidden, and still read by id.
 * @param id The id of the Facility.
 * @param options includeArchived returns an archived facility too.
 * @returns A Facility object, without its professional ids.
 */
export const getFacilityById = async (
    id: string,
    options: ArchivedReadOptions = {}
): Promise<Result<FacilityParent>> => {
    try {
        // Validate the incoming id
        const validationResult = validateIdInput(id)

        if (validationResult.hasErrors) {
            logger.warn('Validation Error: invalid facility id', { field: 'id', errorCode: ErrorCode.INVALID_ID })
            return {
                data: {} as gqlTypes.Facility,
                hasErrors: true,
                errors: (validationResult.errors ?? []).map(err => ({
                    ...err,
                    field: 'getFacilityById'
                }))
            }
        }

        // Fetch the facility row
        const facilityRow = await db
            .selectFrom('facilities')
            .selectAll()
            .where('id', '=', id)
            // A test clinic is hidden from every list but read by id, for its claim link and dashboard.
            .$if(options.includeArchived !== true, query => query
                .where('archived_at', 'is', null)
                .where(eb => eb.or([eb('hidden_at', 'is', null), eb('is_test', '=', true)])))
            .executeTakeFirst()

        // A missing facility is the caller's to handle, not a server failure (and not a Sentry event).
        if (!facilityRow) {
            return {
                data: {} as gqlTypes.Facility,
                hasErrors: true,
                errors: [{
                    field: 'getFacilityById',
                    errorCode: ErrorCode.NOT_FOUND,
                    httpStatus: 404
                }]
            }
        }

        return {
            data: facilityFromRow(facilityRow),
            hasErrors: false
        }
    } catch (error) {
        logger.error('ERROR: Error retrieving facility by id', errorLogFields(error))
        return {
            data: {} as gqlTypes.Facility,
            hasErrors: true,
            errors: [{
                field: 'getFacilityById',
                errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
                httpStatus: 500
            }]
        }
    }
}

/**
 * Returns the set of Facility IDs that are linked to any of the given HP IDs.
 * Why a Set?
 * - A single facility can be linked to multiple HPs. Using a Set automatically
 * removes duplicates so the caller gets unique facility IDs.
 * @param hpIds Array of Healthcare Professional IDs to look up.
 * @returns A Set of facility IDs that have at least one relation with the provided HPs.
 * @throws Propagates the database error if the query fails.
 */
async function getFacilityIdsByHpIds(hpIds: string[]): Promise<Set<string>> {
    // Query the junction table to find all facility ids related to the given HP ids
    const rows = await db
        .selectFrom('hps_facilities')
        .select('facilities_id')
        .where('hps_id', 'in', hpIds)
        .execute()

    // Use a Set to ensure each facility id appears only once
    return new Set(rows.map(row => row.facilities_id))
}

/**
 * Loads the professional ids for each facility from the junction table in one query.
 * The per-request DataLoader in loaders.ts batches every facility in a response into one call.
 * Archived professionals are left out unless includeArchived is set, so a public clinic page
 * never links to a doctor page that is gone. The links themselves are kept.
 * @param facilityIds Facility ids to look up.
 * @param options includeArchived keeps archived professionals, for moderators.
 * @returns A map from facility id to its professional ids. A facility with none is not in the map.
 */
export async function hpIdsByFacilityIds(
    facilityIds: string[],
    options: ArchivedReadOptions = {}
): Promise<Map<string, string[]>> {
    const hpIdsByFacility = new Map<string, string[]>()

    if (!facilityIds.length) {
        return hpIdsByFacility
    }

    const relations = await db
        .selectFrom('hps_facilities')
        .innerJoin('hps', 'hps.id', 'hps_facilities.hps_id')
        .select(['hps_facilities.hps_id', 'hps_facilities.facilities_id'])
        .where('hps_facilities.facilities_id', 'in', facilityIds)
        .$if(options.includeArchived !== true, query => query.where('hps.archived_at', 'is', null))
        .execute()

    for (const relation of relations) {
        const list = hpIdsByFacility.get(relation.facilities_id) ?? []

        list.push(relation.hps_id)
        hpIdsByFacility.set(relation.facilities_id, list)
    }

    return hpIdsByFacility
}

/**
 * Facilities that advertise every requested language, either on the facility
 * or on one linked professional. One query, so a long match list is not truncated.
 * Does not create a professional.
 */
async function facilityIdsAdvertisingLanguages(languages: gqlTypes.Locale[]): Promise<Set<string>> {
    const requested = JSON.stringify(languages)
    const result = await sql<{ id: string }>`
        SELECT id FROM facilities
        WHERE supported_languages @> ${requested}::jsonb
        UNION
        SELECT hps_facilities.facilities_id AS id
        FROM hps_facilities
        JOIN hps ON hps.id = hps_facilities.hps_id
        WHERE hps.spoken_languages @> ${requested}::jsonb
          AND hps.archived_at IS NULL
          AND hps_facilities.facilities_id IS NOT NULL
    `.execute(db)

    return new Set(result.rows.map(row => row.id))
}

/**
 * null means the caller should not add an id filter.
 * An empty array means nothing matches.
 */
async function facilityIdSubsetForFilters(
    filters: gqlTypes.FacilitySearchFilters
): Promise<string[] | null> {
    let subset: Set<string> | null = null

    if (filters.healthcareProfessionalIds?.length) {
        subset = await getFacilityIdsByHpIds(filters.healthcareProfessionalIds as string[])

        if (!subset.size) {
            return []
        }
    }

    if (filters.spokenLanguages?.length && !matchesThroughProfessional(filters)) {
        subset = intersectIds(subset, await facilityIdsAdvertisingLanguages(filters.spokenLanguages))

        if (!subset.size) {
            return []
        }
    }

    return subset ? Array.from(subset) : null
}

function intersectIds(subset: Set<string> | null, ids: Set<string>): Set<string> {
    return subset ? new Set([...subset].filter(id => ids.has(id))) : ids
}

/**
 * Creates a new Facility. 
 * Any healthcareprofessionalIds will build an association, but it won't create a healthcare professional. 
 * You need to call the createHealthcareProfessional function separately. This prevents hidden side effects.
 * @param facilityInput 
 * @returns A Facility with a list containing the ID of the initial HealthcareProfessional that was created.
 */
export async function createFacility(
    facilityInput: gqlTypes.CreateFacilityInput,
    updatedBy: string
): Promise<Result<FacilityParent>> {
    try {
        // Validate input before attempting database operations
        const validationResult = validateCreateFacilityInput(facilityInput)

        if (validationResult.hasErrors) {
            return validationResult as Result<FacilityParent>
        }

        const isOnline = facilityInput.online === true
        let cityId: string | null = null
        let verificationStatus: string = 'UNVERIFIED_LOCATION'

        if (isOnline) {
            const onlineStatus = resolveOnlineFacilityStatus({
                requested: facilityInput.verificationStatus,
                currentStatus: null,
                website: facilityInput.contact.website,
                nameEn: facilityInput.nameEn,
                nameJa: facilityInput.nameJa
            })

            if (onlineStatus.hasErrors) {
                return { data: {} as gqlTypes.Facility, hasErrors: true, errors: onlineStatus.errors }
            }

            verificationStatus = onlineStatus.data
        } else {
            const publication = resolveFacilityPublication({
                cityId: facilityInput.cityId,
                verificationStatus: facilityInput.verificationStatus
            })

            if (publication.hasErrors) {
                return {
                    data: {} as gqlTypes.Facility,
                    hasErrors: true,
                    errors: publication.errors
                }
            }

            if (publication.data.cityId && !isCityRecordId(publication.data.cityId)) {
                return invalidCityId()
            }

            if (publication.data.cityId && !(await cityExists(publication.data.cityId))) {
                return invalidCityId()
            }

            cityId = publication.data.cityId
            verificationStatus = publication.data.verificationStatus
        }

        // Extract HP IDs for convenience
        const hpIds = (facilityInput.healthcareProfessionalIds ?? []) as string[]
        const storedContact = contactForStorage(facilityInput.contact, { clearLocation: isOnline })
        const canonicalContact = isOnline
            ? { contact: storedContact, placeId: null as string | null }
            : await contactWithCanonicalMapsUrl(storedContact)
        const googlePlaceId = isOnline
            ? null
            : (facilityInput.googlePlaceId?.trim()
                ? facilityInput.googlePlaceId.trim()
                : canonicalContact.placeId)

        if (!isOnline && !googlePlaceId) {
            return placeIdRequired()
        }

        // Execute all database operations in a single atomic transaction.
        // The transaction returns the final plain GraphQL object (not the Kysely result).
        // If any operation fails, everything is automatically rolled back.
        const gqlFacility = await db.transaction().execute(async transaction => {
            // Step 1: Insert facility into PostgreSQL
            // PostgreSQL generates UUID automatically via DEFAULT gen_random_uuid()
            const insertedFacility = await transaction
                .insertInto('facilities')
                .values({
                    name_en: facilityInput.nameEn.trim(),
                    name_ja: facilityInput.nameJa.trim(),
                    contact: canonicalContact.contact,
                    map_latitude: isOnline ? null : (facilityInput.mapLatitude ?? null),
                    map_longitude: isOnline ? null : (facilityInput.mapLongitude ?? null),
                    payment_options: JSON.stringify(normalizePaymentOptions(facilityInput.paymentOptions)),
                    city_id: cityId,
                    google_place_id: googlePlaceId,
                    source: facilityInput.source ?? FacilitySource.Manual,
                    verification_status: verificationStatus,
                    supported_languages: JSON.stringify(uniqueLocales(facilityInput.supportedLanguages ?? [])),
                    care_services: JSON.stringify(normalizeCareServices(facilityInput.careServices ?? [])),
                    japanese_insurance: facilityInput.japaneseInsurance ?? null,
                    japanese_insurance_source:
                        facilityInput.japaneseInsurance === gqlTypes.JapaneseInsurance.NotAccepted
                            ? facilityInput.japaneseInsuranceSource?.trim() || null
                            : null,
                    opening_hours: JSON.stringify(normalizeOpeningHours(facilityInput.openingHours ?? [])),
                    additional_info_en: cleanAdditionalInfo(facilityInput.additionalInfoEn),
                    additional_info_ja: cleanAdditionalInfo(facilityInput.additionalInfoJa),
                    online: isOnline,
                    created_date: new Date().toISOString(),
                    updated_date: new Date().toISOString()
                })
                .returningAll()
                .executeTakeFirstOrThrow() // Throws if insert fails

            // Step 2: Create associations with healthcare professionals (if any provided)
            if (hpIds.length) {
                // Build junction table rows for the many-to-many relationship
                const joinRows = hpIds.map(hpsId => ({
                    hps_id: hpsId,
                    facilities_id: insertedFacility.id
                }))

                // Insert relations into junction table
                // onConflict handles duplicate prevention (composite primary key protection)
                await transaction
                    .insertInto('hps_facilities')
                    .values(joinRows)
                    .onConflict(oc => oc
                        .columns(['hps_id', 'facilities_id'])
                        .doNothing()) // Ignore duplicates instead of failing
                    .execute()
            }

            // Step 3: Convert Kysely result to plain GraphQL object
            // IMPORTANT: This removes Kysely's internal private members (#props)
            // which would cause serialization errors in GraphQL responses
            const plainGqlFacility = facilityWithProfessionalIds(insertedFacility, hpIds)

            // Step 4: Record this creation in the audit log
            // Uses the same transaction (transaction) to ensure atomicity:
            // - If audit log fails, the facility creation is also rolled back
            // - If audit log succeeds, both operations are committed together
            await createAuditLog(transaction, {
                actionType: gqlTypes.ActionType.Create,
                objectType: gqlTypes.ObjectType.Facility,
                updatedBy,
                newValue: plainGqlFacility // Plain object is safe to serialize
            })

            // Return the plain GraphQL object from the transaction
            // CRITICAL: We return plainGqlFacility (plain object), NOT insertedFacility (Kysely object)
            // This ensures GraphQL receives a serializable object without private members
            return plainGqlFacility
        })

        // At this point:
        // - Transaction completed successfully (committed)
        // - gqlFacility is a plain JavaScript object (safe for GraphQL)
        // - All three operations (insert, relations, audit) succeeded atomically

        logger.info(`DB-CREATE: CREATE facility ${gqlFacility.id}.`)

        return {
            data: gqlFacility,
            hasErrors: false
        }
    } catch (error) {
        // If we reach here, the transaction was automatically rolled back
        // No manual cleanup needed - PostgreSQL guarantees consistency
        // The database state is exactly as it was before the transaction started
        logger.error('ERROR: Error creating facility', errorLogFields(error))

        return {
            data: {} as gqlTypes.Facility,
            hasErrors: true,
            errors: [{
                field: 'createFacility',
                errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
                httpStatus: 500
            }]
        }
    }
}
/**
 * Searches for a paginated list of Facilities based on various criteria.
 * This function handles multi-step filtering:
 * - It optionally applies a filter based on associated Healthcare Professional IDs (HP)
 * by performing a preliminary lookup to get a subset of Facility IDs.
 * - It applies scalar filters, ordering, and pagination to the main facilities table.
 * @param filters Optional search and pagination filters for Facilities.
 * @param maxLimit The most rows one page may return (defaults to 100).
 * @returns A Promise that resolves to a Result object containing an array of Facilities,
 * without their professional ids.
 */
export async function searchFacilities(
  filters: gqlTypes.FacilitySearchFilters = {},
  maxLimit = 100,
  options: HiddenReadOptions = {}
): Promise<Result<FacilityParent[]>> {
    try {
        const validationResult = validateFacilitiesSearchInput(filters)

        if (validationResult.hasErrors) {
            return { data: [], hasErrors: true, errors: validationResult.errors }
        }

        const requestedLimit = filters.limit ?? 20
        const limit = requestedLimit > maxLimit ? maxLimit : requestedLimit

        const offset = filters.offset ?? 0

        const facilityIdSubset = await facilityIdSubsetForFilters(filters)

        if (facilityIdSubset && !facilityIdSubset.length) {
            return { data: [], hasErrors: false }
        }

        // Base query on facilities + scalar filters.
        let baseQuery = applyFacilityFilters(db.selectFrom('facilities').selectAll('facilities'), filters, options)

        // If there is a subset of IDs (from HPs or languages), filter with IN.
        if (facilityIdSubset) {
            baseQuery = baseQuery.where('facilities.id', 'in', facilityIdSubset)
        }

        // Determine the field and direction for ordering, falling back to nameEn if no order is specified
        const orderBy = filters.orderBy?.[0]
        const orderColumn = databaseOrderColumn(orderBy?.fieldToOrder, FACILITY_ORDER_COLUMNS)

        if (orderColumn !== null) {
            baseQuery = baseQuery.orderBy(
                sql.ref(`facilities.${orderColumn}`),
                orderBy?.orderDirection === 'desc' ? 'desc' : 'asc'
            )
        } else {
            baseQuery = baseQuery.orderBy('facilities.name_en', 'asc')
        }
        // Facilities can share a name, so the id breaks ties. Without it, Postgres may return tied
        // rows in a different order on each page, and moderation can show one twice and skip one.
        baseQuery = baseQuery.orderBy('facilities.id', 'asc')

        // Execute the main query, applying the offset and limit for the current page
        const paginationRows = await baseQuery.limit(limit).offset(offset).execute()

        return { data: paginationRows.map(row => facilityFromRow(row)), hasErrors: false }
    } catch (err) {
        logger.error('ERROR: searchFacilities', { ...errorLogFields(err), filterKeys: Object.keys(filters) })
        return {
            data: [],
            hasErrors: true,
            errors: [{
                field: 'searchFacilities',
                errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
                httpStatus: 500
            }]
        }
    }
}

/**
 * Counts the total number of Facilities matching the provided filters.
 * This function applies direct scalar filters to the professional data
 * and returns the exact count of the results.
 * add an extra filter if we wanna search only a type of hps
 * @param filters An optional object of search filters for Facilities
 * @returns A Promise that resolves to a Result object containing the count (number) or errors.
 */
export async function countFacilities(
  filters: gqlTypes.FacilitySearchFilters = {},
  options: HiddenReadOptions = {}
): Promise<Result<number>> {
    try {
        const validationResult = validateFacilitiesSearchInput(filters)

        if (validationResult.hasErrors) {
            return { data: 0, hasErrors: true, errors: validationResult.errors }
        }

        // Base query on facilities + scalar filters
        let baseQuery = applyFacilityFilters(
            db.selectFrom('facilities').select(eb => eb.fn.countAll<string>().as('count')),
            filters,
            options
        )

        const facilityIdSubset = await facilityIdSubsetForFilters(filters)

        if (facilityIdSubset && !facilityIdSubset.length) {
            return { data: 0, hasErrors: false }
        }

        if (facilityIdSubset) {
            baseQuery = baseQuery.where('facilities.id', 'in', facilityIdSubset)
        }

        // Postgres returns count(*) as a bigint string.
        const { count } = await baseQuery.executeTakeFirstOrThrow()

        return { data: Number(count), hasErrors: false }
    } catch (err) {
        logger.error('ERROR: countFacilities', { ...errorLogFields(err), filterKeys: Object.keys(filters) })
        return {
            data: 0,
            hasErrors: true,
            errors: [{
                field: 'countFacilities',
                errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
                httpStatus: 500
            }]
        }
    }
}

function invalidPhone(): Result<FacilityParent> {
    return {
        data: {} as FacilityParent,
        hasErrors: true,
        errors: [{
            field: 'phone',
            errorCode: ErrorCode.INVALID_PHONE_NUMBER,
            httpStatus: 400
        }]
    }
}

/**
 * Refuses a phone that does not parse unless it is the value on the locked row. The moderation
 * form resends a stored legacy phone with every contact edit; checking under the lock stops a
 * stale copy from overwriting a phone another moderator just fixed.
 */
function invalidWebsite(): Result<FacilityParent> {
    return {
        data: {} as FacilityParent,
        hasErrors: true,
        errors: [{
            field: 'website',
            errorCode: ErrorCode.INVALID_WEBSITE,
            httpStatus: 400
        }]
    }
}

/** Refuses a website that is not https unless it is the value on the locked row (`isAcceptedUpdateWebsite`). */
function assertWebsiteAcceptedOnLockedRow(website: string | null | undefined, storedContact: unknown): void {
    if (!website) {
        return
    }
    if (!isAcceptedUpdateWebsite(website, storedContactInput(storedContact)?.website)) {
        throw new FacilityUpdateRejected(invalidWebsite())
    }
}

function assertPhoneAcceptedOnLockedRow(phone: string | null | undefined, storedContact: unknown): void {
    if (!phone) {
        return
    }
    if (!isAcceptedUpdatePhone(phone, storedContactInput(storedContact)?.phone)) {
        throw new FacilityUpdateRejected(invalidPhone())
    }
}

/**
 * Any update that leaves a facility in person needs a usable pin, from this update or the locked
 * row (facilities_pin_required). The database checks every updated row, so without this a name
 * edit on a facility left without a pin fails as a server error. Throws
 * `FacilityUpdateRejected` with REQUIRED on both coordinates, so the form can say what is missing.
 */
export function assertInPersonPinOnLockedRow(
    fields: Partial<gqlTypes.UpdateFacilityInput>,
    row: { online: boolean, map_latitude: number | null, map_longitude: number | null }
): void {
    const online = fields.online ?? row.online
    if (online) {
        return
    }
    const latitude = fields.mapLatitude !== undefined ? fields.mapLatitude : row.map_latitude
    const longitude = fields.mapLongitude !== undefined ? fields.mapLongitude : row.map_longitude
    if (hasUsableMapPin(
        latitude === null || latitude === undefined ? null : Number(latitude),
        longitude === null || longitude === undefined ? null : Number(longitude)
    )) {
        return
    }
    throw new FacilityUpdateRejected({
        data: {} as gqlTypes.Facility,
        hasErrors: true,
        errors: [
            { field: 'mapLatitude', errorCode: ErrorCode.REQUIRED, httpStatus: 400 },
            { field: 'mapLongitude', errorCode: ErrorCode.REQUIRED, httpStatus: 400 }
        ]
    })
}

/**
 * A facility going offline needs an address, a Maps link, and a usable pin, from this update or
 * the locked row. Throws `FacilityUpdateRejected` with every missing field.
 */
function assertOfflineLocationComplete(
    fields: Partial<gqlTypes.UpdateFacilityInput>,
    row: { contact: unknown, map_latitude: number | null, map_longitude: number | null }
): void {
    const existingContact = storedContactInput(row.contact)
    const mergedAddress = fields.contact?.address !== undefined
        ? fields.contact.address
        : existingContact?.address
    const mergedMapsUrl = fields.contact?.googleMapsUrl !== undefined
        ? fields.contact.googleMapsUrl
        : (existingContact?.googleMapsUrl ?? '')
    const mergedLat = fields.mapLatitude !== undefined
        ? fields.mapLatitude
        : row.map_latitude
    const mergedLng = fields.mapLongitude !== undefined
        ? fields.mapLongitude
        : row.map_longitude
    const offlineLocationErrors: NonNullable<Result<FacilityParent>['errors']> = []
    if (!mergedAddress) {
        offlineLocationErrors.push({
            field: 'contact.address',
            errorCode: ErrorCode.REQUIRED,
            httpStatus: 400
        })
    }
    if (!(mergedMapsUrl ?? '').trim()) {
        offlineLocationErrors.push({
            field: 'contact.googleMapsUrl',
            errorCode: ErrorCode.REQUIRED,
            httpStatus: 400
        })
    }
    if (!hasUsableMapPin(
        mergedLat === null ? null : Number(mergedLat),
        mergedLng === null ? null : Number(mergedLng)
    )) {
        offlineLocationErrors.push({
            field: 'mapLatitude',
            errorCode: ErrorCode.REQUIRED,
            httpStatus: 400
        })
        offlineLocationErrors.push({
            field: 'mapLongitude',
            errorCode: ErrorCode.REQUIRED,
            httpStatus: 400
        })
    }
    if (offlineLocationErrors.length > 0) {
        throw new FacilityUpdateRejected({
            data: {} as gqlTypes.Facility,
            hasErrors: true,
            errors: offlineLocationErrors
        })
    }
}

type PublicationPatch = { city_id: string | null, verification_status: string }

/**
 * City and status to store on an update, or undefined to leave both. An online facility, or one
 * becoming online, follows resolveOnlineFacilityStatus. An in-person one needs a city to be
 * confirmed. Throws FacilityUpdateRejected for an expected refusal.
 */
async function publicationPatchForUpdate(
    fields: Partial<gqlTypes.UpdateFacilityInput>,
    originalFacility: Selectable<FacilitiesTable>
): Promise<PublicationPatch | undefined> {
    const online = fields.online ?? originalFacility.online === true

    if (online) {
        return onlinePublicationPatch(fields, originalFacility)
    }

    if (fields.cityId === undefined && fields.verificationStatus === undefined) {
        return undefined
    }

    const requestedStatus = verificationStatusForUpdate(
        originalFacility.city_id,
        originalFacility.verification_status as gqlTypes.FacilityVerificationStatus,
        fields.cityId,
        fields.verificationStatus
    )
    const publication = resolveFacilityPublication({
        cityId: fields.cityId !== undefined
            ? fields.cityId
            : originalFacility.city_id,
        verificationStatus: requestedStatus
    })

    if (publication.hasErrors) {
        throw new FacilityUpdateRejected({
            data: {} as gqlTypes.Facility,
            hasErrors: true,
            errors: publication.errors
        })
    }

    const nextCityId = publication.data.cityId

    if (nextCityId && (!isCityRecordId(nextCityId) || !(await cityExists(nextCityId)))) {
        throw new FacilityUpdateRejected(invalidCityId())
    }

    return {
        city_id: publication.data.cityId,
        verification_status: publication.data.verificationStatus
    }
}

function onlinePublicationPatch(
    fields: Partial<gqlTypes.UpdateFacilityInput>,
    originalFacility: Selectable<FacilitiesTable>
): PublicationPatch {
    const wasOnline = originalFacility.online === true
    const storedWebsite = storedContactInput(originalFacility.contact)?.website
    const status = resolveOnlineFacilityStatus({
        requested: fields.verificationStatus,
        currentStatus: wasOnline
            ? originalFacility.verification_status as gqlTypes.FacilityVerificationStatus
            : null,
        website: fields.contact?.website !== undefined ? fields.contact.website : storedWebsite,
        nameEn: typeof fields.nameEn === 'string' ? fields.nameEn : originalFacility.name_en,
        nameJa: typeof fields.nameJa === 'string' ? fields.nameJa : originalFacility.name_ja
    })

    if (status.hasErrors) {
        throw new FacilityUpdateRejected({ data: {} as gqlTypes.Facility, hasErrors: true, errors: status.errors })
    }

    return { city_id: null, verification_status: status.data }
}

/**
 * The write half of updateFacility, inside a caller's transaction. It locks the row, applies the
 * city rules, updates only the fields given, and writes the audit log. An approved correction
 * uses it so the facility change and the submission status commit together.
 * Throws FacilityUpdateRejected for an expected refusal, and an Error when the row is missing.
 */
export async function updateFacilityInTransaction(
    transaction: Transaction<Database>,
    facilityId: string,
    fields: Partial<gqlTypes.UpdateFacilityInput>,
    updatedBy: string,
    resolvedPlaceId: string | null = null
): Promise<{ facility: Selectable<FacilitiesTable>, hpIds: string[] }> {
    // Lock the row first. The city decision has to use this state, not an earlier read.
    const originalFacility = await transaction
        .selectFrom('facilities')
        .selectAll()
        .where('id', '=', facilityId)
        .forUpdate()
        .executeTakeFirst()

    if (!originalFacility) {
        throw new Error(`Could not find facility with id ${facilityId} to update.`)
    }

    assertPhoneAcceptedOnLockedRow(fields.contact?.phone, originalFacility.contact)
    assertWebsiteAcceptedOnLockedRow(fields.contact?.website, originalFacility.contact)

    const becomingOnline = fields.online === true
    const goingOffline = fields.online === false && originalFacility.online === true
    if (goingOffline) {
        assertOfflineLocationComplete(fields, originalFacility)
    } else {
        assertInPersonPinOnLockedRow(fields, originalFacility)
    }

    const publicationPatch = await publicationPatchForUpdate(fields, originalFacility)

    // Fetch original HP relations
    const originalRelations = await transaction
        .selectFrom('hps_facilities')
        .select('hps_id')
        .where('facilities_id', '=', facilityId)
        .execute()

    const originalHpIds = originalRelations.map(r => r.hps_id)

    // Update scalar fields on facilities table (if any provided)
    const updatePayload: Record<string, unknown> = {
        ...buildFacilityUpdatePatch(
            fields,
            storedContactInput(originalFacility.contact) ?? undefined
        ),
        ...publicationPatch
    }
    if (
        !becomingOnline
        && resolvedPlaceId
        && !originalFacility.google_place_id
        && fields.googlePlaceId === undefined
    ) {
        updatePayload.google_place_id = resolvedPlaceId
    }

    const willBeOnline = fields.online === true
        || (fields.online !== false && originalFacility.online)
    const nextPlaceId = 'google_place_id' in updatePayload
        ? updatePayload.google_place_id
        : originalFacility.google_place_id
    if (!willBeOnline && !nextPlaceId) {
        throw new FacilityUpdateRejected(placeIdRequired())
    }
    
    let updatedFacility = originalFacility

    if (Object.keys(updatePayload).length > 1) {
        // Has fields to update beyond just updatedDate
        updatedFacility = await transaction
            .updateTable('facilities')
            .set(updatePayload)
            .where('id', '=', facilityId)
            .returningAll()
            .executeTakeFirstOrThrow()

        logger.info(`DB-UPDATE: facilities ${facilityId} scalar fields updated.`)
    } else {
        // No scalar fields to update, but touch updatedDate to track the change
        updatedFacility = await transaction
            .updateTable('facilities')
            .set({ updated_date: new Date().toISOString() })
            .where('id', '=', facilityId)
            .returningAll()
            .executeTakeFirstOrThrow()
    }

    // Update relationships (if any provided)
    let finalHpIds = originalHpIds

    if (fields.healthcareProfessionalIds && fields.healthcareProfessionalIds.length) {
        finalHpIds = await processHealthcareProfessionalRelationshipChanges(
            transaction,
            facilityId,
            fields.healthcareProfessionalIds
        )
    }

    // Create audit log entry
    // If this fails, the entire transaction (including updates) is rolled back
    const oldGqlFacility = facilityWithProfessionalIds(originalFacility, originalHpIds)
    const newGqlFacility = facilityWithProfessionalIds(updatedFacility, finalHpIds)

    await createAuditLog(transaction, {
        actionType: gqlTypes.ActionType.Update,
        objectType: gqlTypes.ObjectType.Facility,
        updatedBy,
        oldValue: oldGqlFacility,
        newValue: newGqlFacility
    })

    // Return the updated facility and final HP IDs for mapping
    return { facility: updatedFacility, hpIds: finalHpIds }
}

/**
 * Updates a Facility in the database based on the id.
 * - Scalar fields are updated on facilities
 * - Relationship changes (HPs) are applied in hps_facilities via the provided actions
 * - Returns the updated Facility
*/
export const updateFacility = async (
    facilityId: string,
    fieldsToUpdate: Partial<gqlTypes.UpdateFacilityInput>,
    updatedBy: string
): Promise<Result<FacilityParent>> => {
    try {
        // Validate input before attempting database operations
        const validationResult = validateUpdateFacilityInput(fieldsToUpdate, {
            legacyPhoneCheckedUnderLock: true,
            legacyWebsiteCheckedUnderLock: true
        })

        if (validationResult.hasErrors) {
            return validationResult as Result<FacilityParent>
        }

        let fields = fieldsToUpdate
        let resolvedPlaceId: string | null = null
        // Only canonicalize when this update supplies a Maps URL. An omitted URL
        // keeps the stored one in buildFacilityUpdatePatch.
        if (
            fields.contact
            && fields.online !== true
            && (fields.contact.googleMapsUrl ?? '').trim()
        ) {
            const canonicalContact = await contactWithCanonicalMapsUrl(fields.contact)
            resolvedPlaceId = canonicalContact.placeId
            fields = {
                ...fields,
                contact: canonicalContact.contact
            }
        }

        // Execute all database operations in a single atomic transaction
        const result = await db.transaction().execute(transaction =>
            updateFacilityInTransaction(transaction, facilityId, fields, updatedBy, resolvedPlaceId))

        // Map database result to GraphQL type
        const gqlFacility = facilityWithProfessionalIds(result.facility, result.hpIds)

        return { data: gqlFacility, hasErrors: false }
    } catch (error) {
        if (error instanceof FacilityUpdateRejected) {
            return error.result
        }

        // If we reach here, the transaction was automatically rolled back
        // The facility remains in its original state
        const errorMessage = (error as Error).message
        
        if (errorMessage.includes('Could not find facility')) {
            logger.warn(`updateFacility: facility not found: ${facilityId}`)
            return {
                data: {} as gqlTypes.Facility,
                hasErrors: true,
                errors: [{
                    field: 'updateFacility',
                    errorCode: ErrorCode.INVALID_ID,
                    httpStatus: 404
                }]
            }
        }

        logger.error(`ERROR: Error updating facility ${facilityId}`, errorLogFields(error))
        return {
            data: {} as gqlTypes.Facility,
            hasErrors: true,
            errors: [{
                field: 'updateFacility',
                errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
                httpStatus: 500
            }]
        }
    }
}

/**
 * Apply relationship changes (Create/Delete) between ONE facility and MANY HPs.
 * In SQL this means insert/delete rows in the join table hps_facilities.
 * @returns the final list of HP ids for that facility
 */
async function processHealthcareProfessionalRelationshipChanges(
    transaction: Transaction<Database>,
    facilityId: string,
    changes: gqlTypes.Relationship[]
): Promise<string[]> {
    if (!changes || !changes.length) {
        // No changes, return current state
        const currentRelations = await transaction
            .selectFrom('hps_facilities')
            .select('hps_id')
            .where('facilities_id', '=', facilityId)
            .execute()
        
        //eslint-disable-next-line
        return currentRelations.map((r: any) => r.hps_id)
    }

    // Split creates and deletes
    const toCreate = changes
        .filter(c => c.action === gqlTypes.RelationshipAction.Create)
        .map(c => ({
            hps_id: c.otherEntityId,
            facilities_id: facilityId
        }))

    const toDelete = changes
        .filter(c => c.action === gqlTypes.RelationshipAction.Delete)
        .map(c => c.otherEntityId)

    // Process inserts (if any)
    if (toCreate.length) {
        await transaction
            .insertInto('hps_facilities')
            .values(toCreate)
            //eslint-disable-next-line
            .onConflict((oc: any) => oc
                .columns(['hps_id', 'facilities_id'])
                .doNothing())
            .execute()
    }

    // Process deletes (if any)
    if (toDelete.length) {
        await transaction
            .deleteFrom('hps_facilities')
            .where('facilities_id', '=', facilityId)
            .where('hps_id', 'in', toDelete)
            .execute()
    }

    // Return the final list of HPs for this facility
    const finalRelations = await transaction
        .selectFrom('hps_facilities')
        .select('hps_id')
        .where('facilities_id', '=', facilityId)
        .execute()

    //eslint-disable-next-line
    return finalRelations.map((r: any) => r.hps_id)
}

/** Thrown inside the delete transaction so it rolls back. */
/**
 * Facilities published under one city. Rows with no city stay out of this list.
 */
export async function listPublishedCityFacilities(
    prefecture: string,
    citySlug: string
): Promise<Result<FacilityParent[]>> {
    try {
        const cityResult = await findCityBySlug(prefecture, citySlug)

        if (cityResult.hasErrors) {
            return { data: [], hasErrors: true, errors: cityResult.errors }
        }

        if (!cityResult.data) {
            return { data: [], hasErrors: false }
        }

        const rows = await db
            .selectFrom('facilities')
            .selectAll()
            .where('city_id', '=', cityResult.data.id)
            .where('verification_status', '<>', gqlTypes.FacilityVerificationStatus.UnverifiedLocation)
            .where('archived_at', 'is', null)
            .where('hidden_at', 'is', null)
            .execute()

        return { data: rows.map(row => facilityFromRow(row)), hasErrors: false }
    } catch (error) {
        logger.error('ERROR: listPublishedCityFacilities', errorLogFields(error))
        return {
            data: [],
            hasErrors: true,
            errors: [{
                field: 'cityFacilities',
                errorCode: ErrorCode.SERVER_ERROR,
                httpStatus: 500
            }]
        }
    }
}
