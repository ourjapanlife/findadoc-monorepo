/**
 * Site-wide identity used in titles, canonicals, and social meta.
 *
 * Keep this in one place: nuxt.config.ts cannot hold a function `titleTemplate`
 * (it is serialized into the app manifest and functions are dropped), so app.vue
 * formats titles at runtime with `formatPageTitle`. Canonicals always use
 * SITE_ORIGIN so prerendered HTML points at production, not localhost.
 */
export const SITE_TITLE = 'Find a Doc, Japan'

export const SITE_ORIGIN = 'https://www.findadoc.jp'

/** Find a Doc for Clinics, the clinic dashboard app (`apps/clinics`). Its dev server runs on 3002. */
export const CLINICS_ORIGIN = 'https://clinics.findadoc.jp'
export const CLINICS_LOCAL_ORIGIN = 'http://localhost:3002'

/** Find a Doc Book, where patients book and manage a visit (`apps/book`). Its dev server runs on 3003. */
export const BOOK_ORIGIN = 'https://book.findadoc.jp'
export const BOOK_LOCAL_ORIGIN = 'http://localhost:3003'

/** The site's dev server. A local app links to it instead of production. */
export const SITE_LOCAL_ORIGIN = 'http://localhost:3000'

/**
 * The fallback description, and the only one /search and the other SPA routes show a
 * crawler, because they ship the shared shell. Keep it at or under 125 characters so a
 * social preview does not cut it off, which also keeps it under Google's ~155.
 */
export const SITE_DESCRIPTION
    = 'Find English-speaking and multilingual doctors and clinics in Japan. '
      + 'Search by language, specialty, and location. It\'s free.'

/**
 * The fallback document title for routes whose head has not run yet: the SPA shell that
 * /search and the other client-only routes ship to crawlers. It already carries the brand, so
 * `formatPageTitle` does not add it twice.
 */
export const SITE_DEFAULT_TITLE = `English-speaking doctors in Japan · ${SITE_TITLE}`

/**
 * A new card gets a new file name. LinkedIn, preview checkers, and the CDN cache an image
 * by URL, so replacing the bytes at the old name keeps showing the old picture.
 * `findadoc-social.jpg` stays in public/ for links that already point at it.
 */
export const SITE_SOCIAL_IMAGE = `${SITE_ORIGIN}/findadoc-social-home.jpg`

/**
 * The official logo, a 512×512 PNG of `public/favicon.svg`. Search engines and AI
 * assistants read it from the Organization JSON-LD and the MCP server info, so they show
 * our mark instead of a social card or a guess. A new mark gets a new file name, for the
 * same caching reason as the social card. Keep the MCP copy (`apps/mcp/src/brand.ts`) in step.
 */
export const SITE_LOGO = `${SITE_ORIGIN}/findadoc-logo.png`

export const SITE_LOGO_SIZE = 512

/** Every social card is 1200×630, the size LinkedIn, Facebook, and X expect. */
export const SITE_SOCIAL_IMAGE_WIDTH = 1200

export const SITE_SOCIAL_IMAGE_HEIGHT = 630

/** English alt for the default head in nuxt.config. Pages use the translated `socialImage.siteAlt`. */
export const SITE_SOCIAL_IMAGE_ALT = `${SITE_TITLE}: find doctors in Japan who speak your language`

export const SITE_SOCIAL_IMAGE_ALT_KEY = 'socialImage.siteAlt'

/**
 * Pages with their own share card. Every other page uses `SITE_SOCIAL_IMAGE`. One image
 * serves every locale of the page; its alt text is an i18n key with a `{site}` token.
 */
export const PAGE_SOCIAL_IMAGES = {
    '/about': {
        url: `${SITE_ORIGIN}/findadoc-social-about.jpg`,
        altKey: 'socialImage.aboutAlt'
    },
    '/insurance': {
        url: `${SITE_ORIGIN}/findadoc-social-insurance.jpg`,
        altKey: 'socialImage.insuranceAlt'
    },
    '/submit': {
        url: `${SITE_ORIGIN}/findadoc-social-submit.jpg`,
        altKey: 'socialImage.submitAlt'
    }
} as const satisfies Record<string, { url: string, altKey: string }>

export const SITE_SITEMAP_URL = `${SITE_ORIGIN}/sitemap.xml`

const BRAND_SUFFIX = ` · ${SITE_TITLE}`

/** Search results show about this many half-width characters of a title (see `titleDisplayWidth`). */
export const PAGE_TITLE_MAX = 60

// East Asian Wide and Fullwidth blocks: Hangul Jamo, CJK and kana, Hangul syllables, compatibility
// ideographs, vertical and small forms, full-width forms, and the supplementary ideograph planes.
const WIDE_RANGES: readonly (readonly [number, number])[] = [
    [0x1100, 0x115F],
    [0x2E80, 0xA4CF],
    [0xAC00, 0xD7A3],
    [0xF900, 0xFAFF],
    [0xFE30, 0xFE4F],
    [0xFF00, 0xFF60],
    [0xFFE0, 0xFFE6],
    [0x20000, 0x3FFFD]
]

function characterWidth(character: string): number {
    const code = character.codePointAt(0) ?? 0
    return WIDE_RANGES.some(([start, end]) => code >= start && code <= end) ? 2 : 1
}

/**
 * How wide a title shows in a search result, in half-width characters. A Japanese, Chinese, or
 * Korean character takes about twice the room of a Latin one, so it counts as two.
 */
export function titleDisplayWidth(text: string): number {
    let width = 0
    for (const character of text) {
        width += characterWidth(character)
    }
    return width
}

/** The longest start of `text` that is at most `maxWidth` wide, never splitting a character. */
function cutToWidth(text: string, maxWidth: number): string {
    let width = 0
    let cut = ''
    for (const character of text) {
        width += characterWidth(character)
        if (width > maxWidth) {
            break
        }
        cut += character
    }
    return cut
}

function fitsTitle(text: string): boolean {
    return titleDisplayWidth(text) <= PAGE_TITLE_MAX
}

/**
 * Builds a document title that always includes the brand, never doubles it, and
 * never produces a leading " · Brand" when a page has not set a title.
 *
 * Untitled pages (and pages whose title is already the brand) fall back to the
 * brand alone, so the homepage can opt into a descriptive title without
 * `titleTemplate` rendering "Find a Doc, Japan · Find a Doc, Japan".
 */
export function formatPageTitle(title?: string | null): string {
    const trimmed = title?.trim() ?? ''

    if (!trimmed || trimmed === SITE_TITLE) {
        return SITE_TITLE
    }

    if (trimmed.endsWith(BRAND_SUFFIX)) {
        return trimmed
    }

    // A long title keeps its own words and drops the brand, which the result already shows by its site name.
    const branded = `${trimmed}${BRAND_SUFFIX}`
    return fitsTitle(branded) ? branded : trimmed
}

/**
 * The title of a hub or facet page: its heading, whole, because the heading is the phrase people
 * search for ("English-Speaking Doctors and Clinics in Tokyo"). The brand is added only when it
 * fits. A heading past the limit keeps the clause before its colon when that fits
 * ("Physical Medicine and Rehabilitation in Tokyo"), else it is cut at a word with an ellipsis.
 */
export function headingDocumentTitle(heading: string): string {
    const trimmed = heading.trim()
    if (fitsTitle(trimmed)) {
        return trimmed
    }
    const clause = trimmed.split(/[:：]/u)[0]?.trim() ?? ''
    if (clause.length > 0 && clause.length < trimmed.length && fitsTitle(clause)) {
        return clause
    }
    const cut = cutToWidth(trimmed, PAGE_TITLE_MAX - 1)
    // Cut at a word, so the title never ends on half a word ("Englis…").
    const lastSpace = cut.lastIndexOf(' ')
    // Text without spaces (Japanese, Chinese) is cut where it stands.
    const words = lastSpace > cut.length / 2 ? cut.slice(0, lastSpace) : cut
    return `${words.replace(/[\s:,·-]+$/u, '')}…`
}

const FULL_WIDTH_BRACKET_LOCALES = new Set(['ja-JP', 'zh-CN'])

/** Joins the first `head` and last `tail` parts around an ellipsis, or undefined once they meet. */
function joinAroundCut(parts: readonly string[], head: number, tail: number, spaced: boolean): string | undefined {
    if (head + tail >= parts.length) {
        return undefined
    }
    const joiner = spaced ? ' ' : ''
    return `${parts.slice(0, head).join(joiner)}${spaced ? ' … ' : '…'}${parts.slice(parts.length - tail).join(joiner)}`
}

function cutMiddle(parts: readonly string[], maxWidth: number, spaced: boolean): string | undefined {
    const fits = (head: number, tail: number) => {
        const text = joinAroundCut(parts, head, tail, spaced)
        return text !== undefined && titleDisplayWidth(text) <= maxWidth
    }
    if (!fits(1, 1)) {
        return undefined
    }
    let head = 1
    let tail = 1
    // The end of a name tells two branches apart, so it gets two parts for each one the start gets.
    let grew = true
    while (grew) {
        grew = false
        for (const side of ['tail', 'tail', 'head'] as const) {
            const nextHead = side === 'head' ? head + 1 : head
            const nextTail = side === 'tail' ? tail + 1 : tail
            if (fits(nextHead, nextTail)) {
                head = nextHead
                tail = nextTail
                grew = true
            }
        }
    }
    return joinAroundCut(parts, head, tail, spaced)
}

/**
 * Shortens a name to `maxWidth` by cutting its middle ("Japan Association for … Tokai Hospital"),
 * so the start and the distinctive end both stay. It cuts at words, or between characters when the
 * name has too few words. Undefined when even that does not fit.
 */
function middleCutName(name: string, maxWidth: number): string | undefined {
    return cutMiddle(name.split(/\s+/u), maxWidth, true) ?? cutMiddle([...name], maxWidth, false)
}

/**
 * The title of a clinic or doctor page: the whole name, then its city so that two clinics or doctors
 * with one name get different titles ("Kojima Dental Clinic, Shinjuku", 「小島歯科（新宿区）」).
 * A name too long to carry its city loses words from its middle, not its end, so two branches of one
 * group keep different titles. The brand is added after, only when it fits (`formatPageTitle`).
 */
export function directoryDocumentTitle(name: string, place: string, localeCode: string): string {
    const trimmedName = name.trim()
    const trimmedPlace = place.trim()
    const suffix = !trimmedPlace || trimmedPlace === trimmedName
        ? ''
        : FULL_WIDTH_BRACKET_LOCALES.has(localeCode) ? `（${trimmedPlace}）` : `, ${trimmedPlace}`
    if (fitsTitle(`${trimmedName}${suffix}`)) {
        return `${trimmedName}${suffix}`
    }
    const shortName = middleCutName(trimmedName, PAGE_TITLE_MAX - titleDisplayWidth(suffix))
    return shortName === undefined ? headingDocumentTitle(trimmedName) : `${shortName}${suffix}`
}

/**
 * The title of a facet whose heading names a place last, such as a language and specialty page. A heading
 * that `headingDocumentTitle` would cut loses its place, and pages in different prefectures then share one
 * title. This tries the shorter form from `shortTitle` instead, and if that is still too long it shortens
 * the specialty, never the place.
 */
export function placeKeepingTitle(
    heading: string,
    shortTitle: (specialty: string) => string,
    specialty: string
): string {
    const whole = headingDocumentTitle(heading)
    if (!whole.endsWith('…')) {
        return whole
    }
    let label = specialty.trim()
    let candidate = shortTitle(label).trim()
    while (!fitsTitle(candidate) && label.length > 1) {
        const lastSpace = label.lastIndexOf(' ')
        // Text without spaces (Japanese, Chinese) loses one character at a time.
        label = lastSpace > 0 ? label.slice(0, lastSpace) : label.slice(0, -1)
        candidate = shortTitle(`${label.replace(/[\s,·-]+$/u, '')}…`).trim()
    }
    return candidate
}

/**
 * The organisation's public contact address. It replaced a Google Form everywhere the site
 * asks people to get in touch, so the contact a bank or partner sees is on our own domain.
 */
export const CONTACT_EMAIL = 'contact@findadoc.jp'

export const CONTACT_MAILTO = `mailto:${CONTACT_EMAIL}`

/** Registered name, as published in the footer and on /npo. */
export const NPO_LEGAL_NAME = 'NPO法人Find a Doc Japan'

/** The 13-digit corporate number (法人番号) from the National Tax Agency. Shown on /npo. */
export const NPO_REGISTRATION_NUMBER = '9011005010215'

/**
 * The year the project was founded, as /about says. It is the Organization `foundingDate`.
 * NPO certification came later (28 August 2023, shown on /npo) and is not the founding.
 */
export const ORGANIZATION_FOUNDING_YEAR = '2020'

/** The balance sheet linked from /npo and `npo.md`. Keep the two in step. */
export const NPO_BALANCE_SHEET_URL = 'https://docs.google.com/spreadsheets/d/1pt-Jqt9FrMtaFnJy-ND00Q8xXhsgMQ3a/edit?rtpof=true&sd=true'

/** Public profiles linked from the footer, menu, and about page. */
export const GITHUB_ORGANIZATION_URL = 'https://github.com/ourjapanlife'

export const LINKEDIN_ORGANIZATION_URL = 'https://www.linkedin.com/company/find-a-doc-japan/'

export const THREADS_PROFILE_URL = 'https://www.threads.com/@findadoc_japan'

export const X_PROFILE_URL = 'https://x.com/findadoc_japan'

export const BLUESKY_PROFILE_URL = 'https://bsky.app/profile/findadoc-japan.bsky.social'

export const INSTAGRAM_PROFILE_URL = 'https://www.instagram.com/findadoc_japan/'

export const ORGANIZATION_PROFILE_URLS = [
    GITHUB_ORGANIZATION_URL,
    LINKEDIN_ORGANIZATION_URL
] as const

/**
 * Production MCP host from findadoc-mcp. Streamable HTTP is `/mcp`.
 * The same process serves the REST OpenAPI document at `/openapi.yaml`.
 */
export const MCP_SERVER_URL = 'https://mcp.findadoc.jp/mcp'

export const MCP_OPENAPI_URL = 'https://mcp.findadoc.jp/openapi.yaml'
