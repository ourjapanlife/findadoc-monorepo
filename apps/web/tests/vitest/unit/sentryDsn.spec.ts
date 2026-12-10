/// <reference types="vitest/globals" />
import { expect } from 'chai'
import { isValidSentryDsn } from '@findadoc/web-base/utils/sentryDsn'

describe('isValidSentryDsn', () => {
    it('accepts a DSN with a key, a host, and a numeric project id', () => {
        expect(isValidSentryDsn('https://abc123@o12345.ingest.sentry.io/4501234')).to.equal(true)
    })

    it('refuses the placeholder secret name', () => {
        expect(isValidSentryDsn('NUXT_PUBLIC_SENTRY_DSN')).to.equal(false)
    })

    it('refuses an empty or missing value', () => {
        expect(isValidSentryDsn('')).to.equal(false)
        expect(isValidSentryDsn('   ')).to.equal(false)
        expect(isValidSentryDsn(undefined)).to.equal(false)
    })

    it('refuses a DSN without a key or a project id', () => {
        expect(isValidSentryDsn('https://o12345.ingest.sentry.io/4501234')).to.equal(false)
        expect(isValidSentryDsn('https://abc123@o12345.ingest.sentry.io/')).to.equal(false)
        expect(isValidSentryDsn('https://abc123@o12345.ingest.sentry.io/project')).to.equal(false)
    })

    it('refuses http unless it is allowed for development', () => {
        const dsn = 'http://abc123@localhost:9000/1'
        expect(isValidSentryDsn(dsn)).to.equal(false)
        expect(isValidSentryDsn(dsn, true)).to.equal(true)
    })

    it('refuses other schemes', () => {
        expect(isValidSentryDsn('javascript://abc@host/1', true)).to.equal(false)
    })
})
