import { GUIDES } from './guideContent'
import { DEFAULT_LOCALE_CODE, HUB_PRERENDER_LOCALE_CODES, unlocalizedPath } from '@findadoc/web-base/utils/localePath'

/**
 * Guides: general information pages built the way `/insurance` is, prerendered in the
 * hub locales, each with a Markdown twin for agents. A guide is published only when a doctor
 * or pharmacist has reviewed it and every hub locale has its text, so a draft never ships.
 */
export const GUIDE_PATH_PREFIX = '/guides'

export type GuideLocaleCode = typeof HUB_PRERENDER_LOCALE_CODES[number]

export type GuideSection = {
    heading: string
    paragraphs: readonly string[]
    items?: readonly string[]
}

export type GuideLink = {
    label: string
    /** An official page, `https:` only. */
    url: string
}

export type GuideBody = {
    title: string
    /** One or two sentences for the meta description and the page lead. */
    description: string
    sections: readonly GuideSection[]
    sources: readonly GuideLink[]
    /** Directory pages the guide points readers to, such as `/tokyo/psychiatry`. */
    related: readonly { label: string, path: string }[]
}

export type GuideReview = {
    reviewer: string
    /** "Pharmacist", "Physician". Shown next to the name. */
    reviewerRole: string
    /** `YYYY-MM-DD` in Japan time. */
    lastReviewed: string
}

export type Guide = {
    slug: string
    /** Missing until a doctor or pharmacist has reviewed the English and Japanese text. */
    review?: GuideReview
    bodies: Partial<Record<GuideLocaleCode, GuideBody>> & { 'en-US': GuideBody }
}

export function guidePath(slug: string): string {
    return `${GUIDE_PATH_PREFIX}/${slug}`
}

/** `/guides/bringing-medicine` → `/guides/bringing-medicine.md`, the English twin. */
export function guideMarkdownPath(slug: string): string {
    return `${guidePath(slug)}.md`
}

export function isGuidePath(path: string): boolean {
    const bare = unlocalizedPath(path)
    return bare === GUIDE_PATH_PREFIX || bare.startsWith(`${GUIDE_PATH_PREFIX}/`)
}

/** Reviewed, and written in every hub locale. */
export function isPublishedGuide(guide: Guide): boolean {
    return guide.review !== undefined && HUB_PRERENDER_LOCALE_CODES.every(code => guide.bodies[code] !== undefined)
}

export function publishedGuides(guides: readonly Guide[] = GUIDES): Guide[] {
    return guides.filter(isPublishedGuide)
}

export function findPublishedGuide(slug: string, guides: readonly Guide[] = GUIDES): Guide | undefined {
    return publishedGuides(guides).find(guide => guide.slug === slug)
}

/** The guide in the reader's language. A locale outside the hub list reads English, unindexed. */
export function guideBodyFor(guide: Guide, localeCode: string): GuideBody {
    const bodies: Partial<Record<string, GuideBody>> = guide.bodies
    return bodies[localeCode] ?? guide.bodies[DEFAULT_LOCALE_CODE]
}
