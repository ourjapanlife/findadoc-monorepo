import { unlocalizedPath } from './localePath'

/**
 * Pages behind sign-in. Moderators and clinic staff are a handful of people who
 * open these all day, so their visits would drown out the visitors analytics is for,
 * and the clinic dashboard shows patient bookings. `/dashboard` is the clinic-host
 * bounce to the clinic dashboard.
 */
export const SIGNED_IN_PAGE_ROOTS = ['my-page', 'clinic-dashboard', 'dashboard'] as const

/**
 * Pages the Google tag never runs on: the signed-in pages, and booking (`/book/[clinicId]`
 * holds the intake form with health answers, `/book/manage` the patient's booking).
 * An Ads tag has no purpose there, and it must never be able to read patient data.
 */
export const GOOGLE_TAG_EXCLUDED_ROOTS = [...SIGNED_IN_PAGE_ROOTS, 'book'] as const

function firstSegment(path: string): string {
    return unlocalizedPath(path).split(/[?#]/)[0]?.split('/')[1] ?? ''
}

/** True when the Google tag must not load or send on `path`, with or without a locale prefix. */
export function isGoogleTagExcludedPath(path: string): boolean {
    return (GOOGLE_TAG_EXCLUDED_ROOTS as readonly string[]).includes(firstSegment(path))
}
