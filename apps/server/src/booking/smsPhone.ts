import { parsePhoneNumberFromString } from 'libphonenumber-js/max'
import { phoneTextToParse } from '../../utils/stringUtils.js'

// Number types that can take a text. Some plans (the US, Canada) cannot tell a mobile from a
// landline, so FIXED_LINE_OR_MOBILE is allowed.
const TEXTABLE_TYPES: ReadonlySet<string> = new Set(['MOBILE', 'FIXED_LINE_OR_MOBILE'])

/**
 * The E.164 form of a number that can take a text message, or null.
 *
 * A Japanese number may be written with or without +81. Any other country needs its +country
 * code. This uses the full libphonenumber metadata, which knows every country's mobile ranges, so
 * a landline, an 050 IP phone, or a toll-free number is refused. It stays on the server; the
 * metadata is too large for the site's bundle.
 */
export function toSmsE164(raw: string | null | undefined): string | null {
    const text = phoneTextToParse(raw)
    if (text === null) {
        return null
    }
    const parsed = parsePhoneNumberFromString(text, 'JP')
    if (parsed === undefined || !parsed.isValid()) {
        return null
    }
    const type = parsed.getType()
    return type !== undefined && TEXTABLE_TYPES.has(type) ? parsed.number : null
}
