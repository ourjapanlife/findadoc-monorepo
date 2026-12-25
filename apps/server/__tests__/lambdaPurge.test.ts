import { afterEach, describe, expect, it, vi } from 'vitest'
import { handler } from '../src/lambdaPurge.js'
import * as answerPurge from '../src/booking/answerPurge.js'
import * as patientNotices from '../src/booking/patientNotices.js'
import * as smsVerification from '../src/booking/smsVerification.js'
import * as listingPurge from '../src/listing/purge.js'
import * as notesPurge from '../src/submissions/notesPurge.js'
import * as uploadPurge from '../utils/purgeExpiredBookingUploads.js'

/** Every purge succeeds with nothing to do, so a test changes only the one it is about. */
function quietPurges() {
    vi.spyOn(notesPurge, 'purgeExpiredSubmissionNotes').mockResolvedValue({
        notesDue: 0, notesCleared: 0, auditEntriesDue: 0, auditEntriesCleared: 0
    })
    vi.spyOn(listingPurge, 'purgeListingData').mockResolvedValue({
        documentsDeleted: 0,
        documentsFailed: 0,
        draftsDeleted: 0,
        claimsDeleted: 0,
        changeRequestsDeleted: 0,
        licensesCleared: 0
    })
    vi.spyOn(answerPurge, 'purgeExpiredBookingAnswers').mockResolvedValue({
        answersDue: 0, answersErased: 0, reasonsCleared: 0, answersOverdue: 0
    })
    return {
        codes: vi.spyOn(smsVerification, 'purgeSmsVerifications').mockResolvedValue({ smsCodesDeleted: 2 }),
        notices: vi.spyOn(patientNotices, 'purgePatientNotices').mockResolvedValue({ patientNoticesDeleted: 3 })
    }
}

describe('booking purge Lambda', () => {
    afterEach(() => {
        vi.restoreAllMocks()
    })

    it('still deletes SMS codes and patient notices when the upload purge fails', async () => {
        const { codes, notices } = quietPurges()
        vi.spyOn(uploadPurge, 'purgeExpiredBookingUploads').mockRejectedValue(new Error('S3 is down'))

        await expect(handler()).rejects.toThrow('Booking purge failed')

        expect(codes).toHaveBeenCalledWith({ write: true })
        expect(notices).toHaveBeenCalledWith({ write: true })
    })

    it('fails the run when the SMS code or notice purge fails, after the other purges ran', async () => {
        const { notices } = quietPurges()
        notices.mockRejectedValue(new Error('connection lost'))
        const uploads = vi.spyOn(uploadPurge, 'purgeExpiredBookingUploads').mockResolvedValue({
            scanned: 0, purged: 0, unclaimed: 0, unclaimedDeleted: 0, failed: 0, overdue: 0
        })

        await expect(handler()).rejects.toThrow('Booking contacts purge failed')

        expect(uploads).toHaveBeenCalledWith({ write: true })
    })
})
