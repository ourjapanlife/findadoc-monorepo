import { isValidWebsite } from '../../utils/stringUtils.js'

/**
 * True when a contact update may keep this website: a valid https URL, or the exact value already
 * stored on the facility. A correction approval and the moderation form resend the stored website
 * with every contact change, so a legacy `http://` row must not block an unrelated edit. A new
 * value that is not https is still refused.
 */
export function isAcceptedUpdateWebsite(website: string, storedWebsite: string | null | undefined): boolean {
    if (isValidWebsite(website)) {
        return true
    }
    const stored = (storedWebsite ?? '').trim()
    return stored !== '' && website.trim() === stored
}
