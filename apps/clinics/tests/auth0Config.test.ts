import { describe, expect, it } from 'vitest'
import { AUTH0_CLIENT_ID, auth0CacheLocation, auth0ClientOptions, safeReturnPath } from '../utils/auth0Config'

describe('clinics Auth0 settings', () => {
    it('keeps tokens in memory on the deployed origin and in localStorage only on localhost', () => {
        expect(auth0CacheLocation('https://clinics.findadoc.jp')).toBe('memory')
        expect(auth0CacheLocation('https://pr-12.d123.amplifyapp.com')).toBe('memory')
        expect(auth0CacheLocation('http://localhost:3002')).toBe('localstorage')
        expect(auth0CacheLocation('not a url')).toBe('memory')
    })

    it('signs in with the site application and sends the user back to this app', () => {
        const options = auth0ClientOptions('https://clinics.findadoc.jp')

        expect(options.clientId).toBe(AUTH0_CLIENT_ID)
        expect(options.authorizationParams.redirect_uri).toBe('https://clinics.findadoc.jp')
        expect(options.authorizationParams.audience).toBe('findadoc')
    })

    it('returns only to a path on this app', () => {
        expect(safeReturnPath('/submissions?page=2')).toBe('/submissions?page=2')
        expect(safeReturnPath('//evil.example')).toBe('/')
        expect(safeReturnPath('https://evil.example')).toBe('/')
        expect(safeReturnPath(undefined)).toBe('/')
    })
})
