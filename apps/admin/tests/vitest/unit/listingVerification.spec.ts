import { describe, expect, it } from 'vitest'
import { ListingClaimStatus, Locale } from '@findadoc/graphql'
import {
    changeNeedsCity,
    claimApproveBlockKey,
    claimContactKey,
    claimNeedsCall,
    DECISION_NOTE_MAX,
    decisionNoteInput,
    decisionNoteProblem,
    documentHref,
    facilityChangeRows,
    httpsHref,
    nameLine,
    parseChangeRequest,
    professionalChangeRows,
    verificationErrorKey,
    websiteHost
} from '~/utils/listingVerification'

// Fake clinic and doctor values only.
const ADDRESS = {
    addressLine1En: '1-2-3 Example',
    addressLine1Ja: '例町1-2-3',
    addressLine2En: '',
    addressLine2Ja: '',
    cityEn: 'Minato',
    cityJa: '港区',
    postalCode: '100-0000',
    prefectureEn: 'Tokyo',
    prefectureJa: '東京都'
}
const ROMAJI = { firstName: 'Hana', lastName: 'Example', locale: Locale.EnUs }
const JAPANESE = { firstName: '花', lastName: '例', locale: Locale.JaJp }

describe('decisionNoteProblem', () => {
    it('needs a note to reject', () => {
        expect(decisionNoteProblem(false, '')).toBe('required')
        expect(decisionNoteProblem(false, '   ')).toBe('required')
        expect(decisionNoteProblem(false, 'The document is unreadable.')).toBeNull()
    })

    it('approves without a note', () => {
        expect(decisionNoteProblem(true, '')).toBeNull()
    })

    it('refuses a note over the API limit either way', () => {
        const long = 'a'.repeat(DECISION_NOTE_MAX + 1)

        expect(decisionNoteProblem(true, long)).toBe('tooLong')
        expect(decisionNoteProblem(false, long)).toBe('tooLong')
        expect(decisionNoteProblem(false, 'a'.repeat(DECISION_NOTE_MAX))).toBeNull()
    })

    it('sends a blank note as null', () => {
        expect(decisionNoteInput('  ')).toBeNull()
        expect(decisionNoteInput(' ok ')).toBe('ok')
    })
})

describe('parseChangeRequest', () => {
    it('reads a clinic change and keeps only known fields', () => {
        const parsed = parseChangeRequest({
            facilityId: 'facility-1',
            professionalId: null,
            changes: JSON.stringify({ nameEn: 'New Clinic', address: ADDRESS, note: ' Moved ', extra: 1 })
        })

        expect(parsed).toEqual({
            kind: 'facility',
            facilityId: 'facility-1',
            changes: { nameEn: 'New Clinic', address: ADDRESS, note: 'Moved' }
        })
        expect(changeNeedsCity(parsed)).toBe(true)
    })

    it('needs no city for a name change', () => {
        const parsed = parseChangeRequest({
            facilityId: 'facility-1',
            professionalId: null,
            changes: JSON.stringify({ nameJa: '新しいクリニック' })
        })

        expect(parsed.kind).toBe('facility')
        expect(changeNeedsCity(parsed)).toBe(false)
    })

    it('reads a doctor name change and drops names in other locales', () => {
        const parsed = parseChangeRequest({
            facilityId: null,
            professionalId: 'professional-1',
            changes: JSON.stringify({ names: [ROMAJI, JAPANESE, { firstName: 'X', lastName: 'Y', locale: 'fr_FR' }] })
        })

        expect(parsed).toEqual({ kind: 'professional', professionalId: 'professional-1', changes: { names: [ROMAJI, JAPANESE] } })
    })

    it('marks broken or empty JSON unreadable', () => {
        expect(parseChangeRequest({ facilityId: 'f', professionalId: null, changes: '{not json' }).kind).toBe('unreadable')
        expect(parseChangeRequest({ facilityId: 'f', professionalId: null, changes: '[]' }).kind).toBe('unreadable')
        expect(parseChangeRequest({ facilityId: 'f', professionalId: null, changes: '{"note":"hi"}' }).kind)
            .toBe('unreadable')
        expect(parseChangeRequest({ facilityId: null, professionalId: 'p', changes: '{"names":[]}' }).kind)
            .toBe('unreadable')
        expect(parseChangeRequest({ facilityId: null, professionalId: null, changes: '{"nameEn":"A"}' }).kind)
            .toBe('unreadable')
    })
})

describe('change rows', () => {
    it('puts the listing now next to the requested clinic values', () => {
        const rows = facilityChangeRows(
            { nameEn: 'Old Clinic', nameJa: '旧クリニック', contact: undefined },
            { nameEn: 'New Clinic', address: ADDRESS }
        )

        expect(rows.map(row => row.field)).toEqual(['nameEn', 'address'])
        expect(rows[0]).toMatchObject({ before: ['Old Clinic'], after: ['New Clinic'] })
        expect(rows[1]?.before).toEqual([])
        expect(rows[1]?.after.length).toBeGreaterThan(0)
    })

    it('shows the doctor names now next to the requested ones', () => {
        const rows = professionalChangeRows([{ ...ROMAJI, firstName: 'Hanna' }], { names: [ROMAJI, JAPANESE] })

        expect(rows).toEqual([
            expect.objectContaining({ field: 'romajiName', before: ['Hanna Example'], after: ['Hana Example'] }),
            expect.objectContaining({ field: 'japaneseName', before: [], after: ['例 花'] })
        ])
    })

    it('writes a Japanese name family name first', () => {
        expect(nameLine(JAPANESE)).toBe('例 花')
        expect(nameLine({ ...ROMAJI, middleName: 'M' })).toBe('Hana M Example')
    })
})

describe('claim rules', () => {
    const pending = { status: ListingClaimStatus.Pending, contactVerified: false, emailDomainMatched: false, hasDocument: true }

    it('offers the phone check only while the contact check has not passed', () => {
        expect(claimNeedsCall(pending)).toBe(true)
        expect(claimNeedsCall({ ...pending, status: ListingClaimStatus.Draft })).toBe(true)
        expect(claimNeedsCall({ ...pending, contactVerified: true })).toBe(false)
        expect(claimNeedsCall({ ...pending, emailDomainMatched: true, contactVerified: true })).toBe(false)
        expect(claimNeedsCall({ ...pending, status: ListingClaimStatus.Rejected })).toBe(false)
    })

    it('blocks approval until the contact check passes and a document is there', () => {
        expect(claimApproveBlockKey(pending)).toBe('verification.claim.contactFirst')
        expect(claimApproveBlockKey({ ...pending, contactVerified: true, hasDocument: false }))
            .toBe('verification.claim.documentFirst')
        expect(claimApproveBlockKey({ ...pending, contactVerified: true })).toBeNull()
        expect(claimApproveBlockKey({ ...pending, status: ListingClaimStatus.Draft, contactVerified: true }))
            .toBe('verification.claim.notPending')
    })

    it('says why the contact check passed', () => {
        expect(claimContactKey({ contactVerified: true, emailDomainMatched: true }))
            .toBe('verification.claim.contactVerifiedByEmail')
        expect(claimContactKey({ contactVerified: true, emailDomainMatched: false }))
            .toBe('verification.claim.contactVerified')
        expect(claimContactKey({ contactVerified: false, emailDomainMatched: false }))
            .toBe('verification.claim.contactNotVerified')
    })
})

describe('links and errors', () => {
    it('links a website only when it is https', () => {
        expect(httpsHref('https://clinic.example')).toBe('https://clinic.example')
        expect(httpsHref('http://clinic.example')).toBeNull()
        expect(httpsHref('javascript:alert(1)')).toBeNull()
        expect(httpsHref('')).toBeNull()
        expect(websiteHost('https://www.clinic.example/about')).toBe('clinic.example')
    })

    it('opens a document link only over http or https', () => {
        expect(documentHref('https://api.example/claim-documents/abc')).toBe('https://api.example/claim-documents/abc')
        expect(documentHref('http://localhost:4000/claim-documents/abc')).toBe('http://localhost:4000/claim-documents/abc')
        expect(documentHref('javascript:alert(1)')).toBeNull()
        expect(documentHref(null)).toBeNull()
    })

    it('names the API refusals this screen knows, and falls back for the rest', () => {
        expect(verificationErrorKey('DECISION_NOTE_REQUIRED')).toBe('verification.errors.noteRequired')
        expect(verificationErrorKey('LISTING_CLAIM_INCOMPLETE')).toBe('verification.errors.claimIncomplete')
        expect(verificationErrorKey('CORRECTION_CITY_REQUIRED')).toBe('verification.errors.cityRequired')
        expect(verificationErrorKey('SOMETHING_NEW')).toBe('verification.errors.generic')
        expect(verificationErrorKey(undefined)).toBe('verification.errors.generic')
        expect(verificationErrorKey('toString')).toBe('verification.errors.generic')
    })
})
