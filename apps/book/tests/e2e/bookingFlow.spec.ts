import { expect } from '@playwright/test'
import { test } from './fixtures'

import {
    SHOWCASE_FACILITY_ID,
    SHOWCASE_SLUG,
    bookFirstOpenStart,
    bookPagePath,
    cancelFromManageLink,
    chooseStartAndSubmit,
    fillContactStep,
    japanWeekday,
    newPatient,
    newPatientContext,
    offeredStarts,
    readSuccess
} from './booking'

/**
 * A patient books the seeded showcase clinic (the multilingual online clinic) against the
 * local API, cancels from the manage link, and a second patient cannot take a time that is
 * already held.
 * The clinic side is apps/clinics/tests/e2e/clinicDashboard.spec.ts. These write real bookings, so they run
 * one after another in Chromium only.
 */

test.describe.configure({ mode: 'serial' })

// The site's e2e server, for the clinic hostname. Unset, the hostname test is skipped.
const SITE_URL = process.env.E2E_SITE_URL

// apps/clinics clinicDashboard.spec.ts books on another weekday.
const day = japanWeekday(3)

test.beforeEach(({ browserName }) => {
    test.skip(browserName !== 'chromium', 'books real times on the local API; one browser is enough')
})

test('the clinic subdomain Book button opens the clinic in the book app, past the preview gate', async ({
    browser,
    baseURL
}) => {
    test.skip(SITE_URL === undefined, 'needs the site\'s e2e server (E2E_SITE_URL) for the clinic hostname')
    const site = new URL(SITE_URL ?? '')
    const book = new URL(baseURL ?? 'http://localhost:3003')
    // A new visitor: the preview cookie the clinic host sets is not the book app's.
    const context = await newPatientContext(browser)
    try {
        const page = await context.newPage()
        await page.goto(`${site.protocol}//${SHOWCASE_SLUG}.localhost:${site.port}/?preview=1`)
        await page.getByTestId('clinic-landing-book').click()

        await expect(page).toHaveURL(new RegExp(`^${book.origin}/${SHOWCASE_FACILITY_ID}\\?preview=1`))
        await expect(page.getByTestId('clinic-booking-heading')).toBeVisible()
        // The showcase has a clinic page, so the Book page carries its wordmark, not Find a Doc's header (§4).
        await expect(page.getByTestId('clinic-branded-wordmark')).toHaveText('Multilingual Online Clinic')
        await expect(page.getByTestId('book-header')).toHaveCount(0)
        await expect(page.getByTestId('book-footer-credit')).toHaveAttribute('href', 'http://localhost:3000/')
    } finally {
        await context.close()
    }
})

test('a patient books, sees the manage link, and the time is no longer offered', async ({ page }) => {
    const booking = await bookFirstOpenStart(page, day, newPatient('Book'))

    await page.goto(bookPagePath(day))
    await fillContactStep(page, newPatient('Next'))
    expect(await offeredStarts(page, day)).not.toContain(booking.start)
})

test('a patient cancels from the manage link with a reason, and the time is offered again', async ({
    page,
    browser,
    baseURL
}) => {
    const booking = await bookFirstOpenStart(page, day, newPatient('Cancel'))

    // The manage link opens without the preview cookie: a patient can always cancel.
    const patientContext = await newPatientContext(browser, baseURL)
    try {
        const manage = await patientContext.newPage()
        await manage.goto(booking.manageUrl)
        await expect(manage.getByTestId('patient-booking-status')).toHaveText(/Requested/)
    } finally {
        await patientContext.close()
    }

    await cancelFromManageLink(page, booking.manageUrl, 'E2E: plans changed')
    await expect(page.getByTestId('clinic-branded-header')).toBeVisible()
    await expect(page.getByTestId('patient-booking-home')).toBeVisible()

    // "Book another appointment" goes back to this clinic's Book page.
    await page.getByTestId('patient-booking-book-again').click()
    await expect(page.getByTestId('clinic-booking-form')).toBeVisible()
    await page.goto(bookPagePath(day))
    await fillContactStep(page, newPatient('After'))
    expect(await offeredStarts(page, day)).toContain(booking.start)
})

test('a second patient cannot book a time another patient just took', async ({ browser, baseURL }) => {
    const firstContext = await newPatientContext(browser, baseURL)
    const secondContext = await newPatientContext(browser, baseURL)
    try {
        const first = await firstContext.newPage()
        const second = await secondContext.newPage()

        // Both see the same open time before either sends.
        for (const [page, label] of [[first, 'First'], [second, 'Second']] as const) {
            await page.goto(bookPagePath(day))
            await fillContactStep(page, newPatient(label))
        }
        const [start] = await offeredStarts(first, day)
        expect(start).toBeTruthy()
        expect(await offeredStarts(second, day)).toContain(start)

        await chooseStartAndSubmit(first, start!)
        await readSuccess(first, start!)

        await chooseStartAndSubmit(second, start!)
        await expect(second.getByTestId('clinic-booking-form-error')).toBeVisible()
        await expect(second.getByTestId('clinic-booking-success')).toHaveCount(0)
    } finally {
        await firstContext.close()
        await secondContext.close()
    }
})
