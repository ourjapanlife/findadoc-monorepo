/**
 * CSS variable on <html> that holds the cookie banner's height while it is open. A fixed bottom
 * sheet sets `bottom: var(--consent-banner-height, 0px)` so the banner never covers its buttons.
 */
export const CONSENT_BANNER_HEIGHT_VAR = '--consent-banner-height'

/**
 * Keeps `CONSENT_BANNER_HEIGHT_VAR` on `root` equal to the banner's height as it resizes.
 * The returned function stops tracking and removes the variable.
 */
export function trackConsentBannerHeight(banner: HTMLElement, root: HTMLElement): () => void {
    const write = () => {
        root.style.setProperty(CONSENT_BANNER_HEIGHT_VAR, `${banner.offsetHeight}px`)
    }
    write()
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(write)
    observer?.observe(banner)
    return () => {
        observer?.disconnect()
        root.style.removeProperty(CONSENT_BANNER_HEIGHT_VAR)
    }
}
