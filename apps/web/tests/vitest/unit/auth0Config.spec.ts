import { describe, it } from 'vitest'
import { expect } from 'chai'
import { createMemoryHistory, createRouter } from 'vue-router'
import {
    AUTH0_API_AUDIENCE,
    auth0UiLocale,
    buildLoginRoute,
    getAuth0AuthorizationParams,
    getAuth0ClientOptions,
    isAuth0ConsentRequiredError,
    resolveAuthReturnPath,
    sanitizeAuthReturnPath
} from '@/utils/auth0Config'

describe('sanitizeAuthReturnPath', () => {
    it('rejects external and login paths', () => {
        expect(sanitizeAuthReturnPath('//evil.com')).to.equal(null)
        expect(sanitizeAuthReturnPath('/login')).to.equal(null)
        expect(sanitizeAuthReturnPath('/login?returnTo=/')).to.equal(null)
    })

    it('allows internal app paths', () => {
        expect(sanitizeAuthReturnPath('/')).to.equal('/')
        expect(sanitizeAuthReturnPath('/clinic-dashboard?view=settings')).to.equal('/clinic-dashboard?view=settings')
    })
})

describe('resolveAuthReturnPath', () => {
    it('uses returnTo on the login page', () => {
        expect(resolveAuthReturnPath('/login?returnTo=%2Fclinic-dashboard')).to.equal('/clinic-dashboard')
        expect(resolveAuthReturnPath('/login?returnTo=%2Fclinic-dashboard%3Fview%3Dsettings'))
            .to.equal('/clinic-dashboard?view=settings')
    })

    it('keeps the query of a return target the router left unescaped', () => {
        const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:path(.*)*', component: {} }] })
        const login = router.resolve({ path: '/ja-JP/login', query: { returnTo: '/ja-JP/clinic-dashboard?view=facilities' } })

        expect(resolveAuthReturnPath(login.fullPath)).to.equal('/ja-JP/clinic-dashboard?view=facilities')
    })

    it('falls back to home when login has no return target', () => {
        expect(resolveAuthReturnPath('/login')).to.equal('/')
        expect(resolveAuthReturnPath('/login?foo=bar')).to.equal('/')
    })

    it('uses returnTo on a locale-prefixed login page', () => {
        expect(resolveAuthReturnPath('/ja-JP/login?returnTo=%2Fja-JP%2Fclinic-dashboard')).to.equal('/ja-JP/clinic-dashboard')
    })

    it('falls back to the locale home when a locale-prefixed login has no return target', () => {
        expect(resolveAuthReturnPath('/ja-JP/login')).to.equal('/ja-JP')
        expect(resolveAuthReturnPath('/ja-JP/login?foo=bar')).to.equal('/ja-JP')
    })

    it('never returns a locale-prefixed login page', () => {
        expect(resolveAuthReturnPath('/ja-JP/login?returnTo=%2Fja-JP%2Flogin')).to.equal('/ja-JP')
        expect(sanitizeAuthReturnPath('/ja-JP/login?returnTo=/')).to.equal(null)
    })

    it('preserves the current route outside login', () => {
        expect(resolveAuthReturnPath('/clinic-dashboard')).to.equal('/clinic-dashboard')
        expect(resolveAuthReturnPath('/clinic-dashboard?view=settings')).to.equal('/clinic-dashboard?view=settings')
    })
})

describe('getAuth0ClientOptions', () => {
    it('keeps the token cache on localhost so a reload can restore the session', () => {
        const options = getAuth0ClientOptions('http://localhost:3000')

        expect(options.cacheLocation).to.equal('localstorage')
        expect(getAuth0ClientOptions('http://127.0.0.1:3000').cacheLocation).to.equal('localstorage')
        expect(options.authorizationParams.audience).to.equal(AUTH0_API_AUDIENCE)
        expect(options.authorizationParams.redirect_uri).to.equal('http://localhost:3000')
    })

    it('leaves the production cache in memory', () => {
        expect(getAuth0ClientOptions('https://findadoc.jp').cacheLocation).to.equal('memory')
    })
})

describe('buildLoginRoute', () => {
    it('encodes the current page as returnTo', () => {
        expect(buildLoginRoute('/clinic-dashboard?view=settings')).to.deep.equal({
            path: '/login',
            query: { returnTo: '/clinic-dashboard?view=settings' }
        })
    })
})

describe('isAuth0ConsentRequiredError', () => {
    it('detects consent_required from Auth0 error payload', () => {
        expect(isAuth0ConsentRequiredError({
            error: 'consent_required',
            error_description: 'Consent required' // eslint-disable-line camelcase
        })).to.be.true
    })

    it('returns false for unrelated errors', () => {
        expect(isAuth0ConsentRequiredError({ error: 'login_required' })).to.be.false
        expect(isAuth0ConsentRequiredError(null)).to.be.false
    })
})

describe('Auth0 login language', () => {
    it('opens the login page in the language of the page the visitor came from', () => {
        expect(getAuth0AuthorizationParams('https://www.findadoc.jp', 'ja-JP')).to.deep.equal({
            audience: AUTH0_API_AUDIENCE,
            // eslint-disable-next-line camelcase -- Auth0 parameter name
            redirect_uri: 'https://www.findadoc.jp',
            // eslint-disable-next-line camelcase -- Auth0 parameter name
            ui_locales: 'ja'
        })
        expect(auth0UiLocale('zh-CN')).to.equal('zh-CN')
        expect(auth0UiLocale('pt-BR')).to.equal('pt-BR')
        // Auth0 has no plain fr: French is fr-FR, and fr-CA is Canadian French.
        expect(auth0UiLocale('fr-FR')).to.equal('fr-FR')
        expect(auth0UiLocale('en-US')).to.equal('en')
    })

    it('leaves ui_locales out when Auth0 has no such language or no locale is given', () => {
        expect(auth0UiLocale('ne-NP')).to.equal(undefined)
        expect(getAuth0AuthorizationParams('https://www.findadoc.jp', 'ne-NP')).to.not.have.property('ui_locales')
        expect(getAuth0AuthorizationParams('https://www.findadoc.jp')).to.not.have.property('ui_locales')
    })
})
