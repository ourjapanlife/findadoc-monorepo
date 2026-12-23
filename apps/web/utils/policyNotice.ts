/**
 * The site-wide notice for a significant privacy policy change (policy §10).
 * Bump `id` when the next significant change goes out, so visitors who
 * dismissed the last notice see the new one. The notice stops showing on
 * `showUntil`, and the policy page keeps its own "what changed" line.
 */
export const POLICY_NOTICE = {
    id: '2026-12-23',
    // Exclusive: the notice is gone from this day on, in Japan time.
    showUntil: '2027-01-23T00:00:00+09:00'
} as const

export const POLICY_NOTICE_STORAGE_KEY = 'findadoc:policyNoticeDismissed'

export function shouldShowPolicyNotice(now: Date, dismissedId: string | null): boolean {
    return dismissedId !== POLICY_NOTICE.id && now.getTime() < new Date(POLICY_NOTICE.showUntil).getTime()
}
