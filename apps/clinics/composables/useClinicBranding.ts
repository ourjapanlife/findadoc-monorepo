import { getCurrentInstance, onBeforeUnmount } from 'vue'
import type { ClinicBranding } from '@findadoc/graphql'
import { useState } from '#imports'

type BrandingState = { owner: number, branding: ClinicBranding } | null

let nextOwner = 1

/** The header's read of the open clinic's branding. Null shows Find a Doc for Clinics. */
export function useClinicBrandingState() {
    return useState<BrandingState>('clinicBranding', () => null)
}

/**
 * For a page that opens one clinic. `show` puts its branding on the header, and `clear` returns
 * to Find a Doc for Clinics. Leaving the page clears it, unless the next page has already set its
 * own: the incoming page can mount before this one unmounts.
 */
export function useClinicBranding() {
    const state = useClinicBrandingState()
    const owner = nextOwner
    nextOwner += 1

    function show(branding: ClinicBranding): void {
        state.value = { owner, branding }
    }

    function clear(): void {
        if (state.value?.owner === owner) {
            state.value = null
        }
    }

    if (getCurrentInstance() !== null) {
        onBeforeUnmount(clear)
    }

    return { show, clear }
}
