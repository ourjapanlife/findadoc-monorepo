import type { Guide } from './guides'

/**
 * Every guide, drafts included (#373, #374). `publishedGuides` decides what ships: a guide
 * without a review, or without one of the hub locales, is not generated, linked, or listed.
 */
export const GUIDES: readonly Guide[] = []
