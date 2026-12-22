import { sql, type Transaction } from 'kysely'
import { db } from '../kyselyClient.js'
import type { Database } from '../typeDefs/kyselyTypes.js'
import type { ClinicBranding } from '@findadoc/graphql'
import { clinicBrandingFromRow, clinicThemeFromRow } from '../services/clinicSiteService.js'
import type { EmailBrand } from './emailCopy.js'
import { DEFAULT_BOOKING_FORM_ID, parseFormDefinitionIds } from './formDefinitions.js'
import { DEFAULT_ALLOWED_DURATIONS, parseAllowedDurations, resolveDefaultDuration } from './schedule.js'

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const ENGLISH_LOCALE = 'en-US'
const JAPANESE_LOCALE = 'ja-JP'
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type BookingTarget = {
    facilityId: string | null
    clinicSiteId: string | null
    clinicSiteSlug: string | null
    /** Patient-facing name for English and every other non-Japanese reader. */
    clinicName: string
    /** Patient-facing name for Japanese readers: the site's ja-JP name, else clinicName. */
    clinicNameJa: string
    themePrimary: string | null
    /** Header and colour for the branded pages. Null without a non-draft clinic site (§4). */
    branding: ClinicBranding | null
    allowedDurations: number[]
    /** The offered length the Book page preselects. */
    defaultDuration: number
    /** Forms the clinic offers. The first is the default. */
    formDefinitionIds: string[]
    /** True when the facility has a booking_settings row. Patients may book only then. */
    bookingEnabled: boolean
}

// parseAllowedDurations never returns an empty list, so a default always resolves.
function defaultDurationFor(allowed: readonly number[], preferred?: number | null): number {
    return resolveDefaultDuration(allowed, preferred) ?? allowed[0]!
}

function isUuid(value: string): boolean {
    return UUID_PATTERN.test(value)
}

function nonEmpty(value: string | null | undefined): string | null {
    const trimmed = value?.trim() ?? ''
    return trimmed === '' ? null : trimmed
}

/**
 * The clinic name a patient reads. Japanese readers get the site's Japanese name; every other
 * locale gets the English one. Patient emails pass the locale stored on the booking.
 */
export function clinicNameForLocale(
    target: Pick<BookingTarget, 'clinicName' | 'clinicNameJa'>,
    locale: string | null | undefined
): string {
    return locale === JAPANESE_LOCALE ? target.clinicNameJa : target.clinicName
}

/**
 * The clinic header on a patient email: the wordmark in the reader's language, else the clinic
 * name, in the clinic colour. Only a clinic with a branded Book page gets one (online consult v2 §4).
 */
export function emailBrandFor(
    target: Pick<BookingTarget, 'clinicName' | 'clinicNameJa' | 'branding'> | undefined,
    locale: string | null | undefined
): EmailBrand | null {
    if (target === undefined || target.branding === null) {
        return null
    }
    const wordmark = target.branding.wordmark
    const name = locale === JAPANESE_LOCALE
        ? wordmark?.ja ?? wordmark?.en
        : wordmark?.en ?? wordmark?.ja
    return { name: name ?? clinicNameForLocale(target, locale), color: target.branding.primary ?? null }
}

export async function settingsForFacility(facilityId: string | null): Promise<{
    allowedDurations: number[]
    defaultDuration: number
    formDefinitionIds: string[]
    enabled: boolean
}> {
    if (facilityId === null) {
        return {
            allowedDurations: [...DEFAULT_ALLOWED_DURATIONS],
            defaultDuration: defaultDurationFor(DEFAULT_ALLOWED_DURATIONS),
            formDefinitionIds: [DEFAULT_BOOKING_FORM_ID],
            enabled: false
        }
    }

    // Saved settings open booking only at a facility with a booking plan (docs/listing-claims.md).
    const row = await db.selectFrom('booking_settings')
        .leftJoin('booking_plans as plan', 'plan.facility_id', 'booking_settings.facility_id')
        .select(['form_definition_ids', 'allowed_durations', 'default_duration', 'plan.facility_id as plan_facility_id'])
        .where('booking_settings.facility_id', '=', facilityId)
        .executeTakeFirst()

    if (row === undefined) {
        return {
            allowedDurations: [...DEFAULT_ALLOWED_DURATIONS],
            defaultDuration: defaultDurationFor(DEFAULT_ALLOWED_DURATIONS),
            formDefinitionIds: [DEFAULT_BOOKING_FORM_ID],
            enabled: false
        }
    }

    const allowedDurations = parseAllowedDurations(row.allowed_durations)
    return {
        allowedDurations,
        defaultDuration: defaultDurationFor(allowedDurations, row.default_duration),
        formDefinitionIds: parseFormDefinitionIds(row.form_definition_ids),
        enabled: row.plan_facility_id !== null
    }
}

async function targetFromFacility(facilityId: string): Promise<BookingTarget | undefined> {
    const facility = await db.selectFrom('facilities')
        .select(['id', 'name_en', 'name_ja', 'archived_at'])
        .where('id', '=', facilityId)
        .executeTakeFirst()
    if (facility === undefined) {
        return undefined
    }

    const site = await db.selectFrom('clinic_sites')
        .leftJoin('clinic_site_locales as en', join =>
            join.onRef('en.clinic_site_id', '=', 'clinic_sites.id').on('en.locale', '=', ENGLISH_LOCALE))
        .leftJoin('clinic_site_locales as ja', join =>
            join.onRef('ja.clinic_site_id', '=', 'clinic_sites.id').on('ja.locale', '=', JAPANESE_LOCALE))
        .select([
            'clinic_sites.id',
            'clinic_sites.slug',
            'clinic_sites.status',
            'clinic_sites.theme',
            'en.name as name',
            'ja.name as name_ja'
        ])
        .where('clinic_sites.facility_id', '=', facility.id)
        .where('clinic_sites.status', '!=', 'draft')
        .executeTakeFirst()

    const settings = await settingsForFacility(facility.id)
    const clinicName = site?.name?.trim()
        || facility.name_en.trim()
        || facility.name_ja.trim()
        || facility.id
    const theme = site === undefined ? null : clinicThemeFromRow(site.theme)

    return {
        facilityId: facility.id,
        clinicSiteId: site?.id ?? null,
        clinicSiteSlug: site?.slug ?? null,
        clinicName,
        clinicNameJa: nonEmpty(site?.name_ja) ?? clinicName,
        themePrimary: theme?.primary ?? null,
        branding: site === undefined ? null : clinicBrandingFromRow(site.theme, clinicName),
        allowedDurations: settings.allowedDurations,
        defaultDuration: settings.defaultDuration,
        formDefinitionIds: settings.formDefinitionIds,
        // An archived clinic keeps its bookings for staff, but patients cannot book it.
        bookingEnabled: settings.enabled && facility.archived_at === null
    }
}

async function targetFromClinicSite(siteIdOrSlug: string, byId: boolean): Promise<BookingTarget | undefined> {
    let query = db.selectFrom('clinic_sites as site')
        .leftJoin('clinic_site_locales as en', join =>
            join.onRef('en.clinic_site_id', '=', 'site.id').on('en.locale', '=', ENGLISH_LOCALE))
        .leftJoin('clinic_site_locales as ja', join =>
            join.onRef('ja.clinic_site_id', '=', 'site.id').on('ja.locale', '=', JAPANESE_LOCALE))
        .select([
            'site.id',
            'site.slug',
            'site.facility_id',
            'site.status',
            'site.theme',
            'en.name as name',
            'ja.name as name_ja'
        ])
        .where('site.status', '!=', 'draft')

    query = byId
        ? query.where('site.id', '=', siteIdOrSlug)
        : query.where('site.slug', '=', siteIdOrSlug)

    const site = await query.executeTakeFirst()
    if (site === undefined) {
        return undefined
    }

    if (site.facility_id !== null) {
        const fromFacility = await targetFromFacility(site.facility_id)
        if (fromFacility !== undefined) {
            return fromFacility
        }
    }

    const settings = await settingsForFacility(site.facility_id)
    const theme = clinicThemeFromRow(site.theme)
    const clinicName = site.name?.trim() || site.slug
    return {
        facilityId: site.facility_id,
        clinicSiteId: site.id,
        clinicSiteSlug: site.slug,
        clinicName,
        clinicNameJa: nonEmpty(site.name_ja) ?? clinicName,
        themePrimary: theme.primary,
        branding: clinicBrandingFromRow(site.theme, clinicName),
        allowedDurations: settings.allowedDurations,
        defaultDuration: settings.defaultDuration,
        formDefinitionIds: settings.formDefinitionIds,
        bookingEnabled: settings.enabled
    }
}

/** Facility id, clinic site id, or clinic site slug. */
export async function resolveBookingTarget(clinicIdOrSlug: string): Promise<BookingTarget | undefined> {
    const trimmed = clinicIdOrSlug.trim()
    if (trimmed === '') {
        return undefined
    }

    if (isUuid(trimmed)) {
        const byFacility = await targetFromFacility(trimmed)
        if (byFacility !== undefined) {
            return byFacility
        }
        return targetFromClinicSite(trimmed, true)
    }

    if (SLUG_PATTERN.test(trimmed)) {
        return targetFromClinicSite(trimmed, false)
    }

    return undefined
}

/**
 * resolveBookingTarget for the patient surface. A facility books only after its
 * clinic owner saves its booking settings, so a directory clinic that never opted
 * in reads as missing. A clinic site with no facility never books, so every
 * booking row has a facility a clinic member can open.
 */
export async function resolvePublicBookingTarget(clinicIdOrSlug: string): Promise<BookingTarget | undefined> {
    const target = await resolveBookingTarget(clinicIdOrSlug)
    return target?.bookingEnabled === true ? target : undefined
}

/** Facility ids in the list that have saved booking settings and a booking plan. */
export async function bookingEnabledFacilityIds(facilityIds: readonly string[]): Promise<Set<string>> {
    if (facilityIds.length === 0) {
        return new Set()
    }
    const rows = await db.selectFrom('booking_settings')
        .innerJoin('booking_plans as plan', 'plan.facility_id', 'booking_settings.facility_id')
        .select('booking_settings.facility_id')
        .where('booking_settings.facility_id', 'in', [...facilityIds])
        .execute()
    return new Set(rows.map(row => row.facility_id))
}

/**
 * Holds a clinic's booking lock until the transaction ends. Submit, and every write
 * that changes what submit may book (interpreters, interpretation on or off),
 * take it with the same key, so they run one at a time.
 */
export async function lockClinicBookings(transaction: Transaction<Database>, key: string): Promise<void> {
    await sql`SELECT pg_advisory_xact_lock(hashtext(${key}))`.execute(transaction)
}

export function bookingLockKey(target: BookingTarget): string {
    return target.facilityId ?? target.clinicSiteId ?? 'booking'
}
