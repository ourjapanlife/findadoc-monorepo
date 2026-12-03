/**
 * How the static site answers a path on CloudFront (#253). This is what Amplify's custom rules and
 * apps/web/public/_redirects do, written as one CloudFront Function, which cannot ask S3 whether a
 * file exists. So every rule is decided from the path alone:
 *
 * - `/` is `/index.html`. A path that ends in `/` redirects to the same path without it, because
 *   sitemap URLs and canonicals are slashless (`autoSubfolderIndex: false` in nuxt.config.ts).
 * - The client-only pages (search, login, my-page, book, dashboard, clinic-dashboard, u) are the
 *   app shell `/200.html`, in every locale.
 * - A path whose last segment has a dot is a file and is served as it is.
 * - Clinic and doctor HTML is generated for English and Japanese only, and hub and facet HTML for
 *   HUB_LOCALES too (DIRECTORY_PRERENDER_LOCALE_CODES and HUB_PRERENDER_LOCALE_CODES in
 *   apps/web/utils/localePath.ts). In the other locales those URLs render in the browser from
 *   `/200.html`. Marketing pages are generated in every locale.
 * - Anything else is `<path>.html`. A missing file is a real 404 (`/404.html`), never the app shell.
 *
 * Keep the lists in step with nuxt.config.ts and _redirects. infra/__tests__/webRouting.test.ts
 * checks every _redirects rewrite against this function.
 */

/** Every locale with a URL prefix. en-US is the unprefixed default. */
export const PREFIXED_LOCALES = [
    'ja-JP', 'zh-CN', 'vi-VN', 'ko-KR', 'tl-PH', 'ne-NP', 'id-ID', 'pt-BR', 'fr-FR', 'ru-RU', 'de-DE', 'it-IT',
] as const

/** Locales with clinic and doctor HTML. The rest render those pages in the browser. */
export const DIRECTORY_LOCALES = ['en-US', 'ja-JP'] as const

/** Locales with hub and facet HTML (`/tokyo`, `/tokyo/dentistry`) but no clinic or doctor HTML. */
export const HUB_LOCALES = ['zh-CN', 'vi-VN', 'ko-KR'] as const

/** Marketing pages, generated in every locale. */
export const MARKETING_PAGES = ['about', 'terms', 'privacypolicy', 'submit', 'npo', 'insurance', 'contact'] as const

/** Client-only pages served as `/200.html`. `exact` is the page itself; `nested` is anything under it. */
export const CLIENT_PAGES = {
    exact: ['search', 'login', 'my-page', 'book', 'dashboard', 'clinic-dashboard'],
    nested: ['u', 'login', 'my-page', 'book', 'clinic-dashboard'],
} as const

/** Path segments of directory pages that only English and Japanese generate. */
export const DIRECTORY_SEGMENTS = ['clinic', 'doctor'] as const

export interface WebRoutingOptions {
    /**
     * Previews: one distribution serves every pull request (#253). The first hostname label, such
     * as `pr-123-web` in pr-123-web.preview.findadoc.jp, is the S3 prefix the build was uploaded to.
     * A hostname that does not match is a 404.
     */
    previewLabel?: RegExp
}

const ROUTING_CONFIG = {
    prefixedLocales: PREFIXED_LOCALES,
    browserDirectoryLocales: PREFIXED_LOCALES.filter(locale => !(DIRECTORY_LOCALES as readonly string[]).includes(locale)),
    hubLocales: HUB_LOCALES,
    marketingPages: MARKETING_PAGES,
    clientExact: CLIENT_PAGES.exact,
    clientNested: CLIENT_PAGES.nested,
    directorySegments: DIRECTORY_SEGMENTS,
}

/**
 * The viewer-request CloudFront Function source (cloudfront-js-2.0). It also runs in the tests,
 * so it uses only what that runtime has.
 */
export function webRoutingFunctionCode(options: WebRoutingOptions = {}): string {
    const previewLabel = options.previewLabel ? options.previewLabel.source : ''

    return `var CONFIG = ${JSON.stringify(ROUTING_CONFIG)};
var PREVIEW_LABEL = ${previewLabel ? `new RegExp(${JSON.stringify(previewLabel)})` : 'null'};

function has(list, value) {
    return list.indexOf(value) !== -1;
}

function isClientPage(rest) {
    if (rest.length === 1) {
        return has(CONFIG.clientExact, rest[0]);
    }
    return has(CONFIG.clientNested, rest[0]);
}

function isGeneratedInLocale(locale, rest) {
    if (rest.length === 1 && has(CONFIG.marketingPages, rest[0])) {
        return true;
    }
    return has(CONFIG.hubLocales, locale) && !has(CONFIG.directorySegments, rest[0]);
}

function routePath(uri) {
    if (uri === '/') {
        return { uri: '/index.html' };
    }
    if (uri.charAt(uri.length - 1) === '/') {
        // One leading slash only: //evil.example/ would otherwise redirect to another host.
        return { redirect: uri.replace(/\\/+$/, '').replace(/^\\/+/, '/') || '/' };
    }

    var segments = uri.slice(1).split('/');
    var locale = has(CONFIG.prefixedLocales, segments[0]) ? segments[0] : null;
    var rest = locale ? segments.slice(1) : segments;

    if (rest.length > 0 && isClientPage(rest)) {
        return { uri: '/200.html' };
    }
    if (segments[segments.length - 1].indexOf('.') !== -1) {
        return { uri: uri };
    }
    if (locale && rest.length > 0 && has(CONFIG.browserDirectoryLocales, locale) && !isGeneratedInLocale(locale, rest)) {
        return { uri: '/200.html' };
    }
    return { uri: uri + '.html' };
}

function queryString(querystring) {
    var parts = [];
    for (var key in querystring) {
        var entry = querystring[key];
        var values = entry.multiValue ? entry.multiValue : [entry];
        for (var i = 0; i < values.length; i++) {
            parts.push(values[i].value === '' ? key : key + '=' + values[i].value);
        }
    }
    return parts.length ? '?' + parts.join('&') : '';
}

function handler(event) {
    var request = event.request;
    var prefix = '';

    if (PREVIEW_LABEL) {
        var host = request.headers.host ? request.headers.host.value : '';
        var label = host.split('.')[0];
        if (!PREVIEW_LABEL.test(label)) {
            return { statusCode: 404, statusDescription: 'Not Found' };
        }
        prefix = '/' + label;
    }

    var route = routePath(request.uri);
    if (route.redirect) {
        return {
            statusCode: 301,
            statusDescription: 'Moved Permanently',
            headers: { location: { value: route.redirect + queryString(request.querystring) } },
        };
    }

    request.uri = prefix + route.uri;
    return request;
}
`
}

/** A viewer-request function that sends a proxied path to another path on its origin. */
export function rewritePathFunctionCode(path: string): string {
    return `function handler(event) {
    event.request.uri = ${JSON.stringify(path)};
    return event.request;
}
`
}
