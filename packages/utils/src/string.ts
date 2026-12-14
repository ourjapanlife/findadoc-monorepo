import { fitsFieldLimit } from './fieldLimits.js'

export function hasSpecialCharacters(str: string) {
    // eslint-disable-next-line no-useless-escape
    return /[~`!#$%\^&*+=\-\[\]\\';,/{}|\\":<>\?]/g.test(str)
}

export function hasJapaneseCharacters(name: string) {
    return /[\u3005\u3040-\u309f\u30a0-\u30ff\u4e00-\u9faf]+/g.test(name)
}

export function hasLatinCharacters(name: string) {
    return /[a-zA-Z]/g.test(name)
}

export function hasOnlyValidJapaneseAndLatinCharacters(name: string): boolean {
    const compat = name.normalize('NFKC')
    const normalized = compat.normalize('NFC')
    const validChars = /^[A-Za-z0-9 \-\u3005\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]+$/
    return validChars.test(normalized)
}

export function isInvalidName(name: string) {
    // eslint-disable-next-line no-useless-escape
    return /[~!#$%&*+=[\]\\;/{}|:<>\?0-9]+/g.test(name)
}

export function isValidEmail(email: string) {
    return /\S+@\S+\.\S+/.test(email)
}

/**
 * A clinic website: an https URL on a domain name, no login, and no spaces, within the field limit.
 * The domain ends in a letter TLD of two or more letters or an IDN (`xn--`) TLD, so an IP address is refused.
 * It is parsed with `new URL()`, so any case, a port, a query, and a percent-encoded path pass.
 * Empty passes because the field is optional; callers that need a value check that themselves.
 */
/** A top-level domain as `new URL()` writes it: letters, or punycode for an IDN TLD such as .日本. */
const WEBSITE_TLD = /^(?:[a-z]{2,}|xn--[a-z0-9-]+)$/

export function isValidWebsite(website: string): boolean {
    if (website === '') {
        return true
    }
    // `new URL()` also accepts `https:clinic.jp`, which the site cannot link as stored.
    if (!fitsFieldLimit('website', website) || /\s/.test(website) || !/^https:\/\//i.test(website)) {
        return false
    }
    let url: URL
    try {
        url = new URL(website)
    } catch {
        return false
    }
    const labels = url.hostname.split('.')
    return url.protocol === 'https:'
        && labels.length > 1
        && labels.every(label => label !== '')
        && WEBSITE_TLD.test(labels.at(-1) ?? '')
        && url.username === ''
        && url.password === ''
}

export function isFloat(float: string) {
    return /[0-9]+[.][0-9]+/g.test(float)
}

export function isValidPostalCode(postalCode: string) {
    return /^\d{3}-\d{4}$/.test(postalCode)
}

export function hasScriptTags(input: string) {
    const tagPattern = /<script[^>]*>[\s\S]*?<\/script>/i
    return tagPattern.test(input)
}

export function isValidUrl(url: string | URL) {
    try {
        url = new URL(url)
    } catch (e) {
        console.error(`Error: ${e}`)
        return false
    }
    return url.protocol === 'https:'
}

export function convertStringToSentenceCase(theme: string) {
    return !theme.length ? '' : theme.charAt(0).toUpperCase() + theme.slice(1).toLowerCase()
}

export function convertStringToTitleCase(stringToConvert: string) {
    if (!stringToConvert) {
        return ''
    }
    const normalizedString = stringToConvert.replace(/[^a-zA-Z0-9]+/g, ' ').trim()
    const splitStringArray = normalizedString.split(' ')
    const titleCasedWords = splitStringArray.map(word => convertStringToSentenceCase(word))
    return titleCasedWords.join(' ')
}
