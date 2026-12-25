// Deletes booking uploads past retain_until, erases booking answers and cancel notes past
// the answer retention rule, deletes SMS codes (and their phone numbers) a day old and
// patient notices three days old, clears submission notes past retain_until, and applies the
// listing claim and doctor license retention (src/listing/purge.ts), from inside the VPC. An EventBridge rule invokes it once a day. It connects as the API user with an
// IAM token.
//
// It logs one line of counts per purge. No upload id, object key, file name, answer, note,
// or error message: an S3 error can repeat the key, the key holds the patient's file name,
// and a database error can repeat a note.
import { initializeLogger, logger } from './logger.js'
import { initializeKyselyClient } from './kyselyClient.js'
import { purgeExpiredBookingAnswers, type BookingAnswerPurgeResult } from './booking/answerPurge.js'
import { purgeExpiredSubmissionNotes, type SubmissionNotesPurgeResult } from './submissions/notesPurge.js'
import { purgeExpiredBookingUploads, type BookingUploadPurgeResult } from '../utils/purgeExpiredBookingUploads.js'
import { purgeListingData, type ListingPurgeResult } from './listing/purge.js'
import { purgeSmsVerifications } from './booking/smsVerification.js'
import { purgePatientNotices } from './booking/patientNotices.js'

initializeLogger()
await initializeKyselyClient()

type BookingPurgeResult = BookingUploadPurgeResult & BookingAnswerPurgeResult & {
    smsCodesDeleted: number
    patientNoticesDeleted: number
}

/** Runs apart from the booking purge, so one failing does not skip the other. */
async function purgeSubmissionNotes(): Promise<SubmissionNotesPurgeResult | null> {
    try {
        const result = await purgeExpiredSubmissionNotes({ write: true })
        logger.info('submission notes purge', { type: 'submissionNotesPurge', ...result })
        return result
    } catch (error) {
        logger.error('submission notes purge failed', {
            type: 'submissionNotesPurge',
            errorName: error instanceof Error ? error.name : 'unknown'
        })
        return null
    }
}

/** Claim documents, old claims, and doctor license numbers (docs/listing-claims.md). Runs apart, like the notes. */
async function purgeListing(): Promise<ListingPurgeResult | null> {
    try {
        const result = await purgeListingData({ write: true })
        logger.info('listing purge', { type: 'listingPurge', ...result })
        return result
    } catch (error) {
        logger.error('listing purge failed', {
            type: 'listingPurge',
            errorName: error instanceof Error ? error.name : 'unknown'
        })
        return null
    }
}

/** SMS codes and patient notices hold phone numbers and emails. Runs apart, so an upload failure does not keep them. */
async function purgeContacts(): Promise<{ smsCodesDeleted: number, patientNoticesDeleted: number } | null> {
    try {
        const smsCodes = await purgeSmsVerifications({ write: true })
        const notices = await purgePatientNotices({ write: true })
        return { ...smsCodes, ...notices }
    } catch (error) {
        logger.error('booking contacts purge failed', {
            type: 'bookingContactsPurge',
            errorName: error instanceof Error ? error.name : 'unknown'
        })
        return null
    }
}

export const handler = async (): Promise<BookingPurgeResult> => {
    let result: BookingPurgeResult

    const notes = await purgeSubmissionNotes()
    const listing = await purgeListing()
    const contacts = await purgeContacts()

    try {
        const uploads = await purgeExpiredBookingUploads({ write: true })
        const answers = await purgeExpiredBookingAnswers({ write: true })
        result = { ...uploads, ...answers, smsCodesDeleted: 0, patientNoticesDeleted: 0, ...contacts }
    } catch (error) {
        logger.error('booking purge failed', {
            type: 'bookingPurge',
            errorName: error instanceof Error ? error.name : 'unknown'
        })
        throw new Error('Booking purge failed')
    }

    logger.info('booking purge', { type: 'bookingPurge', ...result })

    // A failed run, or an upload or answer still past its rule, counts as a Lambda error,
    // which is what the findadoc-booking-purge-failed alarm watches.
    if (result.failed > 0 || result.overdue > 0 || result.answersOverdue > 0) {
        const overdue = `${result.overdue} uploads and ${result.answersOverdue} answers overdue`
        throw new Error(`Booking purge left ${overdue}, and ${result.failed} failed`)
    }
    if (notes === null) {
        throw new Error('Submission notes purge failed')
    }
    if (contacts === null) {
        throw new Error('Booking contacts purge failed')
    }
    if (listing === null || listing.documentsFailed > 0) {
        throw new Error('Listing purge failed')
    }

    return result
}
