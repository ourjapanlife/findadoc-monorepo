/**
 * How long typing must pause before a search runs, for every search box on the site.
 * 300 ms is the usual search-as-you-type wait: long enough that a typed word runs one search, and short enough
 * that the list still feels instant. A box shows "no match" only once this has passed and the search has run.
 */
export const SEARCH_DEBOUNCE_MS = 300
