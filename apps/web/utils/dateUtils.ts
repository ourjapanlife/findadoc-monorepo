/**
 * A date and time in Japan time, named in the reader's language (e.g. Tue, Jul 01, 2025, 14:30).
 * Japan time so the same moment reads the same for every visitor and on the prerendered page.
 */
export function formatToReadableDate(unformattedDate: string, localeCode = 'en-US') {
    const updatedDateObj = new Date(unformattedDate)
    return updatedDateObj.toLocaleString(localeCode, {
        weekday: 'short',
        month: 'short',
        day: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: 'Asia/Tokyo'
    })
}
