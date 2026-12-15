import { describe, expect, it } from 'vitest'
import { auth0CacheLocation, auth0ClientId, auth0ClientOptions, safeReturnPath } from '../utils/auth0Config'

describe('admin Auth0 settings', () => {
    it('keeps tokens in memory on the deployed origin and in localStorage only on localhost', () => {
        expect(auth0CacheLocation('https://admin.findadoc.jp')).toBe('memory')
        expect(auth0CacheLocation('https://pr-12.d123.amplifyapp.com')).toBe('memory')
        expect(auth0CacheLocation('http://localhost:3001')).toBe('localstorage')
        expect(auth0CacheLocation('not a url')).toBe('memory')
    })

    it('treats an empty client id as not configured', () => {
        expect(auth0ClientId('')).toBeNull()
        expect(auth0ClientId('   ')).toBeNull()
        expect(auth0ClientId(undefined)).toBeNull()
        expect(auth0ClientId('abc123')).toBe('abc123')
    })

    it('sends the user back to this app', () => {
        const options = auth0ClientOptions('abc123', 'https://admin.findadoc.jp')

        expect(options.authorizationParams.redirect_uri).toBe('https://admin.findadoc.jp')
        expect(options.authorizationParams.audience).toBe('findadoc')
    })

    it('returns only to a path on this app', () => {
        expect(safeReturnPath('/submissions?page=2')).toBe('/submissions?page=2')
        expect(safeReturnPath('//evil.example')).toBe('/')
        expect(safeReturnPath('https://evil.example')).toBe('/')
        expect(safeReturnPath(undefined)).toBe('/')
    })
})
