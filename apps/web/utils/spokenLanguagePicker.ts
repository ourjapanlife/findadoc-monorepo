import { Locale } from '@findadoc/graphql'

/*
 * `und` means "undetermined" in the Locale enum. It is not a language a professional speaks,
 * so the moderation picker does not offer it. A stored `und` still shows as a chip.
 */
export const SPOKEN_LANGUAGE_CHOICES: readonly Locale[] = (Object.values(Locale) as Locale[])
    .filter(locale => locale !== Locale.Und)

/** Drops `und` from a language search result. */
export function spokenLanguageMatches(matches: readonly Locale[]): Locale[] {
    return matches.filter(locale => locale !== Locale.Und)
}
