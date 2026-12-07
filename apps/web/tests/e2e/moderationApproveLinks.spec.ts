import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import enUS from '../../i18n/locales/en.json' with { type: 'json' }
import { expect, type Request } from '@playwright/test'
import { test } from './fixtures'
import { graphqlOperation } from './graphqlRequest'

/*
 * A listing linked to an existing clinic and an existing professional approves onto both:
 * approval links that professional to that clinic and creates no new row. The listing is
 * added to the local database first, as the moderator's picks are saved.
 */

type LinkedListing = {
    submissionId: string
    facilityId: string
    professionalId: string
    draftLastName: string
}

type ApprovalOutcome = {
    status: string
    facilityId: string | null
    professionalId: string | null
    linked: boolean
    draftProfessionals: number
}

type ApproveData = { updateSubmission?: { isApproved?: boolean } | null }

/** The approve call sends only isApproved. The save before it sends the whole draft. */
function isApproveRequest(request: Request): boolean {
    if (request.method() !== 'POST') {
        return false
    }
    const input = graphqlOperation(request)?.variables?.input
    return typeof input === 'object' && input !== null
      && 'isApproved' in input && input.isApproved === true
      && Object.keys(input).length === 1
}

function runListingScript(args: string[]): unknown {
    // Node runs the server script itself, like clinicDashboard.spec.ts.
    const run = spawnSync(
        process.execPath,
        ['--loader', 'ts-node/esm', 'scripts/e2e/linkedListing.ts', ...args],
        { cwd: resolve('../server'), encoding: 'utf8' }
    )
    expect(run.status, `linkedListing ${args[0]} failed:\n${run.stdout}\n${run.stderr}`).toBe(0)
    const lastLine = run.stdout.trim().split('\n').at(-1) ?? ''
    return JSON.parse(lastLine)
}

test.describe('Moderation approve links the chosen records', () => {
    test.describe.configure({ timeout: 120_000 })

    test('approves onto the existing clinic and professional without a new row', async ({ page }) => {
        const listing = runListingScript(['create']) as LinkedListing

        await page.setViewportSize({ width: 1728, height: 1077 })
        await page.goto(`/my-page/edit-submission/${listing.submissionId}`)
        await page.waitForLoadState('domcontentloaded')

        await expect(page.getByTestId('mod-edit-submission-approve-button')).toBeVisible({ timeout: 30_000 })
        // The typed draft professional is not used, and the form says so.
        await expect(page.getByTestId('mod-submission-linked-professionals-note'))
            .toHaveText(enUS.modSubmissionForm.linkedProfessionalsReplaceNew)
        await page.getByTestId('mod-edit-submission-approve-button').click()
        // Both records exist, so the confirmation says nothing new is created.
        await expect(page.getByRole('dialog'))
            .toContainText(enUS.modSubmissionForm.approveOutcome.linkExisting.split('{')[0] ?? '')
        // Wait for the approve mutation itself, not the toast: the toast text is also copied into a
        // hidden live region, so a text match alone can find two elements.
        const approveResponse = page.waitForResponse(response => isApproveRequest(response.request()))
        await page.getByTestId('confirmation-modal-confirm').click()
        const approved = await (await approveResponse).json() as { errors?: unknown[], data?: ApproveData }
        expect(approved.errors).toBeUndefined()
        expect(approved.data?.updateSubmission?.isApproved).toBe(true)

        await expect(page.getByText(enUS.modSubmissionForm.successMessageApproved, { exact: true })).toBeVisible()

        const outcome = runListingScript(['check', listing.submissionId, listing.draftLastName]) as ApprovalOutcome
        expect(outcome).toEqual({
            status: 'approved',
            facilityId: listing.facilityId,
            professionalId: listing.professionalId,
            linked: true,
            draftProfessionals: 0
        })

        await page.goto(`/my-page/edit-submission/${listing.submissionId}`)
        await expect(page.getByTestId('mod-approved-submission-facility'))
            .toHaveAttribute('href', new RegExp(`/my-page/edit-facility/${listing.facilityId}$`), { timeout: 30_000 })
        await expect(page.getByTestId('mod-approved-submission-professional'))
            .toHaveAttribute('href', new RegExp(`/my-page/edit-healthcare-professional/${listing.professionalId}$`))
    })
})
