import { fetchVerificationCounts, type VerificationCounts } from '~/utils/listingVerificationApi'

/**
 * How many items wait in each verification queue, for the tab badges. Null until loaded or when the
 * API did not answer: the tabs then show no count. A queue refreshes it after each decision.
 */
export function useVerificationCounts() {
    const counts = useState<VerificationCounts | null>('verificationCounts', () => null)
    let refreshes = 0

    async function refresh(): Promise<void> {
        const current = ++refreshes
        const loaded = await fetchVerificationCounts()
        if (current === refreshes) {
            counts.value = loaded
        }
    }

    return { counts, refresh }
}
