import type { Ref } from 'vue'
import { useState } from '#imports'

/**
 * Set by a page that marks itself noindex from its own data, such as a city hub with one clinic.
 * `app.vue` reads it and leaves the page out of the hreflang cluster, like a noindex route.
 */
export function usePageNoindex(): Ref<boolean> {
    return useState<boolean>('page-noindex', () => false)
}
