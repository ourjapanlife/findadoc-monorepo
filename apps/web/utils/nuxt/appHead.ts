import {
    cleanUmamiEnv,
    UMAMI_DATA_HOST_URL,
    UMAMI_SCRIPT_PATH,
    umamiDataDomains,
    umamiUpstreams
} from './umamiProxy'
import { LOCALE_CODES, unlocalizedPath } from '../localePath'

/**
 * Pages behind sign-in. Moderators and clinic staff are a handful of people who
 * open these all day, so their visits would drown out the visitors the dashboard
 * is for. `/dashboard` is the clinic-host bounce to the clinic dashboard.
 */
export const UMAMI_SIGNED_IN_ROOTS = ['my-page', 'clinic-dashboard', 'dashboard'] as const

/** Name of the `window` function the tracker calls through `data-before-send`. */
export const UMAMI_BEFORE_SEND = 'findadocUmamiBeforeSend'

/** True for a signed-in page, with or without a locale prefix. Query and hash do not count. */
export function isUmamiExcludedPath(path: string): boolean {
    const root = unlocalizedPath(path).split('/')[1] ?? ''
    return (UMAMI_SIGNED_IN_ROOTS as readonly string[]).includes(root)
}

/**
 * Defines the `data-before-send` hook before the tracker loads. Umami calls it for
 * every pageview and event, including the automatic ones on client navigation, and
 * drops the send when it returns false. The tracker's `url` is a full URL or a path
 * depending on its version, so both are read against the current origin.
 * Mirrors `isUmamiExcludedPath`.
 */
export const UMAMI_BEFORE_SEND_BOOTSTRAP = `(function () {
  var roots = ${JSON.stringify([...UMAMI_SIGNED_IN_ROOTS])}
  var locales = ${JSON.stringify(LOCALE_CODES)}
  window.${UMAMI_BEFORE_SEND} = function (type, payload) {
    try {
      var url = payload && payload.url ? payload.url : location.href
      var segments = new URL(url, location.origin).pathname.split('/').filter(Boolean)
      if (segments.length && locales.indexOf(segments[0]) !== -1) segments.shift()
      if (segments.length && roots.indexOf(segments[0]) !== -1) return false
    } catch (e) {}
    return payload
  }
})()`

/**
 * The analytics tag, only when it is actually configured.
 *
 * A bare truthiness check is not enough: the deploy environment sets these to the
 * literal two-character string `""`, which is truthy, so the build emitted
 * `<script src='""'>`. An empty `src` resolves against the current document, so every
 * page requested itself as JavaScript — normally a harmless 404, but fatal on any path
 * covered by an SPA rewrite, where it returns HTML with 200 and the parser throws
 * `Unexpected token '<'` before the app can hydrate.
 *
 * The src is a same-origin path, not NUXT_PUBLIC_UMAMI_URL. That variable is the
 * upstream script (cloud.umami.is or a self-hosted tracker). Amplify proxies
 * `/stats.js` and `/api/send` to it so the browser never contacts Umami's hosts,
 * which ad blockers drop. See public/_redirects.
 */
export function umamiScript() {
    const url = cleanUmamiEnv(process.env.NUXT_PUBLIC_UMAMI_URL)
    const siteId = cleanUmamiEnv(process.env.NUXT_PUBLIC_UMAMI_SITE_ID)

    if (!url || !siteId || !umamiUpstreams(url) || process.env.NODE_ENV !== 'production') {
        return []
    }

    return [{
        innerHTML: UMAMI_BEFORE_SEND_BOOTSTRAP,
        tagPosition: 'head' as const
    }, {
        src: UMAMI_SCRIPT_PATH,
        async: true,
        defer: true,
        'data-website-id': siteId,
        'data-host-url': UMAMI_DATA_HOST_URL,
        'data-domains': umamiDataDomains(),
        // /book/manage carries the patient's cancel token in the hash.
        'data-exclude-hash': 'true',
        // Signed-in pages send nothing. See UMAMI_BEFORE_SEND_BOOTSTRAP.
        'data-before-send': UMAMI_BEFORE_SEND
    }]
}

/**
 * Applies the stored colour scheme before first paint.
 *
 * Runs inline in <head> so a returning dark-mode visitor never sees a light flash on a
 * prerendered page. Mirrors the migration in composables/useColorScheme.ts: only an explicit
 * dark choice survives from the old five-colourway picker. Anything else means "auto", which
 * is no class at all — the stylesheet then follows prefers-color-scheme.
 */
export const COLOR_SCHEME_BOOTSTRAP = `(function () {
  try {
    var s = localStorage.getItem('colorScheme')
    if (s !== 'dark' && s !== 'light') s = localStorage.getItem('isDarkMode') === 'true' ? 'dark' : ''
    if (s) document.documentElement.classList.add('theme-' + s)
  } catch (e) {}
})()`
