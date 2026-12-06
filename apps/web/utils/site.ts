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
 * /search, /login, and /book ship to crawlers. It already carries the brand, so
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

export const SITE_SOCIAL_IMAGE_ALT = `${SITE_TITLE}: find doctors in Japan who speak your language`

/**
 * Pages with their own share card. Every other page uses `SITE_SOCIAL_IMAGE`. The
 * cards are English only; one image serves every locale of the page.
 */
export const PAGE_SOCIAL_IMAGES = {
    '/about': {
        url: `${SITE_ORIGIN}/findadoc-social-about.jpg`,
        alt: `${SITE_TITLE}: healthcare in Japan, in your language`
    },
    '/insurance': {
        url: `${SITE_ORIGIN}/findadoc-social-insurance.jpg`,
        alt: `${SITE_TITLE}: paying for a doctor in Japan? Read the guide`
    },
    '/submit': {
        url: `${SITE_ORIGIN}/findadoc-social-submit.jpg`,
        alt: `${SITE_TITLE}: know a doctor who speaks your language? Add a doctor`
    }
} as const satisfies Record<string, { url: string, alt: string }>

export const SITE_SITEMAP_URL = `${SITE_ORIGIN}/sitemap.xml`

const BRAND_SUFFIX = ` · ${SITE_TITLE}`

/** Search results show about this many characters of a title. */
export const PAGE_TITLE_MAX = 60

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
    return branded.length <= PAGE_TITLE_MAX ? branded : trimmed
}

/**
 * The title of a hub or facet page: its heading, whole, because the heading is the phrase people
 * search for ("English-Speaking Doctors and Clinics in Tokyo"). The brand is added only when it
 * fits. A heading past the limit keeps the clause before its colon when that fits
 * ("Physical Medicine and Rehabilitation in Tokyo"), else it is cut at a word with an ellipsis.
 */
export function headingDocumentTitle(heading: string): string {
    const trimmed = heading.trim()
    if (trimmed.length <= PAGE_TITLE_MAX) {
        return trimmed
    }
    const clause = trimmed.split(/[:：]/u)[0]?.trim() ?? ''
    if (clause.length > 0 && clause.length < trimmed.length && clause.length <= PAGE_TITLE_MAX) {
        return clause
    }
    const cut = trimmed.slice(0, PAGE_TITLE_MAX - 1)
    // Cut at a word, so the title never ends on half a word ("Englis…").
    const lastSpace = cut.lastIndexOf(' ')
    // Text without spaces (Japanese, Chinese) is cut where it stands.
    const words = lastSpace > cut.length / 2 ? cut.slice(0, lastSpace) : cut
    return `${words.replace(/[\s:,·-]+$/u, '')}…`
}

const FULL_WIDTH_BRACKET_LOCALES = new Set(['ja-JP', 'zh-CN'])

/**
 * The title of a clinic or doctor page: the whole name, then its city so that two clinics or doctors
 * with one name get different titles ("Kojima Dental Clinic, Shinjuku", 「小島歯科（新宿区）」).
 * The city goes first when the title is too long, then the brand (in `formatPageTitle`). A name
 * longer than the limit on its own is cut at a word, never inside one.
 */
export function directoryDocumentTitle(name: string, place: string, localeCode: string): string {
    const trimmedName = name.trim()
    const trimmedPlace = place.trim()
    if (trimmedPlace && trimmedPlace !== trimmedName) {
        const withPlace = FULL_WIDTH_BRACKET_LOCALES.has(localeCode)
            ? `${trimmedName}（${trimmedPlace}）`
            : `${trimmedName}, ${trimmedPlace}`
        if (withPlace.length <= PAGE_TITLE_MAX) {
            return withPlace
        }
    }
    return headingDocumentTitle(trimmedName)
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
    while (candidate.length > PAGE_TITLE_MAX && label.length > 1) {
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
