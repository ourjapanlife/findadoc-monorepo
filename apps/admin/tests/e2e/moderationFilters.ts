import { expect, type Locator, type Page } from '@playwright/test'

/** The submission queues, as the status chip's option test ids name them. */
export const SUBMISSION_QUEUES = ['NEW', 'FOR_REVIEW', 'APPROVED', 'REJECTED', 'USER_FEEDBACK'] as const

export type SubmissionQueueId = typeof SUBMISSION_QUEUES[number]

/** The Status chip above the submissions list. */
export function submissionStatusChip(page: Page): Locator {
    return page.getByTestId('mod-submission-status-filter')
}

/** The queues the list opens on, as `DEFAULT_SUBMISSION_QUEUES` in utils/submissionQueues.ts names them. */
export const DEFAULT_SUBMISSION_QUEUES: readonly SubmissionQueueId[] = ['NEW', 'USER_FEEDBACK']

/** Leaves one queue ticked on the status chip: reset to the default, tick the queue, then untick the rest. */
export async function showOnlySubmissionQueue(page: Page, queue: SubmissionQueueId): Promise<void> {
    const chip = submissionStatusChip(page)
    await chip.click()
    const reset = page.getByTestId('mod-submission-status-filter-reset')
    if (await reset.isEnabled()) {
        await reset.click()
        await chip.click()
    }
    if (!DEFAULT_SUBMISSION_QUEUES.includes(queue)) {
        await page.getByTestId(`mod-submission-status-filter-option-${queue}`).click()
    }
    for (const item of DEFAULT_SUBMISSION_QUEUES) {
        if (item !== queue) {
            await page.getByTestId(`mod-submission-status-filter-option-${item}`).click()
        }
    }
    for (const item of SUBMISSION_QUEUES) {
        const option = page.getByTestId(`mod-submission-status-filter-option-${item}`)
        await (item === queue ? expect(option).toBeChecked() : expect(option).not.toBeChecked())
    }
    await page.keyboard.press('Escape')
    // One queue is never the default, so the chip always shows a filter in force.
    await expect(chip).toHaveAttribute('data-active', 'true')
}
