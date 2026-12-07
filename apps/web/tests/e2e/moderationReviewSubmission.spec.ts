import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import enUS from '../../i18n/locales/en.json' with { type: 'json' }
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures'

/*
 * Reviewing a submission in fewer clicks: the status header, checks before the confirmation, a
 * confirmation that names what Approve writes, and Approve & next. Each test adds its own new
 * listings (a new online clinic and a new doctor) to the local database, so approving them
 * leaves the seed alone.
 */

type ReviewListing = {
    submissionId: string
    clinicName: string
    doctorName: string
}

type ListingStatus = {
    status: string
    facilityId: string | null
}

function runReviewScript(args: string[]): unknown {
    // Node runs the server script itself, like moderationApproveLinks.spec.ts.
    const run = spawnSync(
        process.execPath,
        ['--loader', 'ts-node/esm', 'scripts/e2e/reviewListing.ts', ...args],
        { cwd: resolve('../server'), encoding: 'utf8' }
    )
    expect(run.status, `reviewListing ${args[0]} failed:\n${run.stdout}\n${run.stderr}`).toBe(0)
    const lastLine = run.stdout.trim().split('\n').at(-1) ?? ''
    return JSON.parse(lastLine)
}

const createListings = (count: number) => runReviewScript(['create', String(count)]) as ReviewListing[]
const listingStatus = (id: string) => runReviewScript(['status', id]) as ListingStatus

/** The text before the first {token}, to find a sentence whose names are filled in. */
const leadingText = (template: string) => template.split('{')[0] ?? template

async function openListing(page: Page, listing: ReviewListing) {
    await page.goto(`/my-page/edit-submission/${listing.submissionId}`)
    await page.waitForLoadState('domcontentloaded')
    await expect(page.getByTestId('mod-edit-submission-approve-button')).toBeVisible({ timeout: 30_000 })
    await expect(page.getByTestId('mod-submission-header')).toBeVisible({ timeout: 30_000 })
}

// The toast's live region repeats its text in a hidden span, so a bare getByText matches twice.
function toastWithText(page: Page, text: string) {
    return page.locator('li[data-status]').filter({ hasText: text })
}

test.describe('Moderation review a submission', () => {
    test.describe.configure({ timeout: 120_000 })

    test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: 1728, height: 1077 })
    })

    test('shows the status, the copyable id, and the submitted name next to the split', async ({ page }) => {
        const [listing] = createListings(1)
        if (!listing) throw new Error('No listing was created.')
        await openListing(page, listing)

        const header = page.getByTestId('mod-submission-header')
        await expect(header.getByTestId('mod-status-pill-NEW')).toBeVisible()
        await expect(header.getByTestId('mod-copy-id-value')).toHaveText(listing.submissionId)
        await expect(page.getByTestId('mod-submitted-name-raw')).toHaveText(listing.doctorName)
        await expect(page.getByTestId('mod-submitted-name-parsed')).toContainText('Test')
    })

    test('lets the moderator select text in preview and keeps fields in the tab order', async ({ page }) => {
        const [listing] = createListings(1)
        if (!listing) throw new Error('No listing was created.')
        await openListing(page, listing)

        const nameInput = page.getByTestId('mod-facility-section-nameEn').locator('input')
        await expect(nameInput).toHaveValue(listing.clinicName)
        await expect(nameInput).toHaveJSProperty('readOnly', true)
        await expect(nameInput).toHaveJSProperty('tabIndex', 0)
        expect(await nameInput.evaluate(element => getComputedStyle(element).pointerEvents)).not.toBe('none')
    })

    test('lists every missing field instead of opening the confirmation', async ({ page }) => {
        const [listing] = createListings(1)
        if (!listing) throw new Error('No listing was created.')
        await openListing(page, listing)

        await page.getByTestId('mod-form-mode-toggle').click()
        await page.getByTestId('mod-facility-section-nameEn').locator('input').fill('')
        await page.getByTestId('mod-facility-section-phone').locator('input').fill('')
        await page.getByTestId('mod-edit-submission-approve-button').click()

        // The fields on screen explain the block, so the form's own summary lists them and no second list repeats it.
        const summary = page.getByTestId('mod-form-error-summary')
        await expect(summary).toContainText(enUS.modFacilitySection.labelFacilityNameEn)
        await expect(summary).toContainText(enUS.modFacilitySection.labelFacilityPhoneNumber)
        await expect(page.getByTestId('mod-approve-problems')).toBeHidden()
        await expect(page.getByTestId('confirmation-modal')).toBeHidden()
        await expect(page.getByTestId('mod-facility-section-nameEn').locator('input')).toBeFocused()
    })

    test('names the clinic and doctor Approve creates, then links to the clinic', async ({ page }) => {
        const [listing] = createListings(1)
        if (!listing) throw new Error('No listing was created.')
        await openListing(page, listing)

        await page.getByTestId('mod-edit-submission-approve-button').click()
        const dialog = page.getByRole('dialog')
        await expect(dialog).toContainText(leadingText(enUS.modSubmissionForm.approveOutcome.createBoth))
        await expect(dialog).toContainText(listing.clinicName)
        await expect(dialog).toContainText(listing.doctorName)
        await expect(page.getByTestId('confirmation-modal-confirm')).toHaveText(enUS.modSubmissionForm.approveConfirmButton)
        await page.getByTestId('confirmation-modal-confirm').click()

        const approvedToast = toastWithText(page, enUS.modSubmissionForm.successMessageApproved)
        await expect(approvedToast).toBeVisible({ timeout: 30_000 })
        const outcome = listingStatus(listing.submissionId)
        expect(outcome.status).toBe('approved')
        expect(outcome.facilityId).not.toBeNull()

        await approvedToast.getByRole('button', { name: enUS.modSubmissionForm.openApprovedFacility }).click()
        await expect(page).toHaveURL(new RegExp(`/my-page/edit-facility/${outcome.facilityId}$`), { timeout: 30_000 })
    })

    test('Approve & next approves and opens the next submission in the queue', async ({ page }) => {
        const [first, second] = createListings(2)
        if (!first || !second) throw new Error('No listings were created.')
        await openListing(page, first)

        await page.getByTestId('mod-edit-submission-approve-next-button').click()
        await expect(page.getByRole('dialog')).toContainText(first.clinicName)
        await page.getByTestId('confirmation-modal-confirm').click()

        await expect(toastWithText(page, enUS.modSubmissionForm.successMessageApproved)).toBeVisible({ timeout: 30_000 })
        await expect(page).toHaveURL(/\/my-page\/edit-submission\//, { timeout: 30_000 })
        await expect(page).not.toHaveURL(new RegExp(first.submissionId))
        await expect(page.getByTestId('mod-submission-header')).toBeVisible({ timeout: 30_000 })
        expect(listingStatus(first.submissionId).status).toBe('approved')
    })
})
