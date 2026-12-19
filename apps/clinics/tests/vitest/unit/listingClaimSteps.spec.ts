import { describe, expect, it } from 'vitest'
import { ListingClaimDocumentKind, ListingClaimStatus } from '@findadoc/graphql'
import {
    awaitsContactCode,
    canEmailContactCode,
    canSubmitClaim,
    claimDocumentProblem,
    contactCheckState,
    nextClaimStep,
    visibleClaimStep
} from '~/utils/listingClaimSteps'

const fresh = { attested: false, claimantName: null, hasDocument: false, documentKind: null }
const withDetails = { ...fresh, attested: true, claimantName: 'Hanako Sato' }
const ready = { ...withDetails, hasDocument: true, documentKind: ListingClaimDocumentKind.InsuranceDesignation }

describe('claim steps', () => {
    it('starts with who you are, then the document, then sending', () => {
        expect(nextClaimStep(fresh)).to.equal('details')
        expect(nextClaimStep(withDetails)).to.equal('document')
        expect(nextClaimStep(ready)).to.equal('review')
    })

    it('needs the attestation as well as a name', () => {
        expect(nextClaimStep({ ...withDetails, attested: false })).to.equal('details')
    })

    it('can send with details and a document, before the phone check', () => {
        expect(canSubmitClaim(withDetails)).to.equal(false)
        expect(canSubmitClaim(ready)).to.equal(true)
    })

    it('shows an earlier step when asked, but never skips ahead', () => {
        expect(visibleClaimStep(ready, 'details')).to.equal('details')
        expect(visibleClaimStep(fresh, 'review')).to.equal('details')
        expect(visibleClaimStep(withDetails, 'nonsense')).to.equal('document')
        expect(visibleClaimStep(withDetails, ['review'])).to.equal('document')
    })

    it('waits for the code only on a sent claim whose contact is not checked', () => {
        expect(awaitsContactCode({ status: ListingClaimStatus.Pending, contactVerified: false })).to.equal(true)
        expect(awaitsContactCode({ status: ListingClaimStatus.Pending, contactVerified: true })).to.equal(false)
        expect(awaitsContactCode({ status: ListingClaimStatus.Draft, contactVerified: false })).to.equal(false)
    })
})

describe('claimDocumentProblem', () => {
    it('takes a PDF, JPEG, or PNG up to 8 MB', () => {
        expect(claimDocumentProblem({ type: 'application/pdf', size: 1024 })).to.equal(null)
        expect(claimDocumentProblem({ type: 'image/png', size: 8 * 1024 * 1024 })).to.equal(null)
    })

    it('refuses other types, empty files, and files over 8 MB', () => {
        expect(claimDocumentProblem({ type: 'image/heic', size: 1024 })).to.equal('type')
        expect(claimDocumentProblem({ type: 'image/jpeg', size: 0 })).to.equal('size')
        expect(claimDocumentProblem({ type: 'image/jpeg', size: 8 * 1024 * 1024 + 1 })).to.equal('size')
    })
})

describe('contact check', () => {
    // Hand-written: the listing's own contact details are what the rule reads.
    const waiting = {
        status: ListingClaimStatus.Pending,
        contactVerified: false,
        emailDomainMatched: false,
        facilityEmail: 'info@clinic.example',
        facilityPhone: '03-5555-0100',
        contactCodeEmailedAt: null,
        contactCodeEmailsLeft: 5
    }

    it('offers the email before any call when the listing has an email', () => {
        expect(contactCheckState(waiting)).to.equal('canEmail')
        expect(canEmailContactCode(waiting)).to.equal(true)
    })

    it('says the code was emailed once it was, and still lets a new one be sent', () => {
        const emailed = { ...waiting, contactCodeEmailedAt: '2026-12-19T01:00:00.000Z', contactCodeEmailsLeft: 4 }
        expect(contactCheckState(emailed)).to.equal('emailed')
        expect(canEmailContactCode(emailed)).to.equal(true)
    })

    it('falls back to the phone call with no listing email or no emails left', () => {
        expect(contactCheckState({ ...waiting, facilityEmail: null })).to.equal('willCall')
        expect(contactCheckState({ ...waiting, contactCodeEmailsLeft: 0 })).to.equal('willCall')
        expect(contactCheckState({ ...waiting, facilityEmail: null, facilityPhone: null })).to.equal('willContact')
        expect(canEmailContactCode({ ...waiting, contactCodeEmailsLeft: 0 })).to.equal(false)
    })

    it('needs no code once the check passed, and sends none before the claim is sent', () => {
        expect(contactCheckState({ ...waiting, emailDomainMatched: true, contactVerified: true }))
            .to.equal('emailMatched')
        expect(contactCheckState({ ...waiting, contactVerified: true })).to.equal('verified')
        expect(canEmailContactCode({ ...waiting, contactVerified: true })).to.equal(false)
        expect(canEmailContactCode({ ...waiting, status: ListingClaimStatus.Draft })).to.equal(false)
    })
})
