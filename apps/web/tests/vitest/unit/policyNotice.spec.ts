/// <reference types="vitest/globals" />
import { expect } from 'chai'
import { POLICY_NOTICE, shouldShowPolicyNotice } from '@/utils/policyNotice'

describe('shouldShowPolicyNotice', () => {
    const before = new Date('2026-12-23T12:00:00+09:00')

    it('shows the notice to a visitor who has not dismissed it', () => {
        expect(shouldShowPolicyNotice(before, null)).to.equal(true)
    })

    it('hides it once this notice is dismissed', () => {
        expect(shouldShowPolicyNotice(before, POLICY_NOTICE.id)).to.equal(false)
    })

    it('shows it again to a visitor who dismissed an older notice', () => {
        expect(shouldShowPolicyNotice(before, '2025-01-01')).to.equal(true)
    })

    it('stops showing it on the day it expires, in Japan time', () => {
        expect(shouldShowPolicyNotice(new Date('2027-01-22T23:59:59+09:00'), null)).to.equal(true)
        expect(shouldShowPolicyNotice(new Date('2027-01-23T00:00:00+09:00'), null)).to.equal(false)
    })
})
