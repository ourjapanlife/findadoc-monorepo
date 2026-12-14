import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive, ref } from 'vue'

const fakeAuth0 = {
    logout: vi.fn(() => Promise.resolve()),
    isLoading: { value: false },
    isAuthenticated: { value: false },
    user: { value: undefined }
}
const fakeRoute = reactive({ path: '/', fullPath: '/' })
const replace = vi.fn(() => Promise.resolve())

vi.mock('~/utils/auth0', () => ({ auth0: fakeAuth0, initializeAuth0: () => Promise.resolve({ install: () => {} }) }))
vi.mock('../../../utils/auth0.js', () => ({ auth0: fakeAuth0, initializeAuth0: () => Promise.resolve({ install: () => {} }) }))
vi.mock('vue-router', async importOriginal => ({
    ...await importOriginal<typeof import('vue-router')>(),
    useRoute: () => fakeRoute,
    useRouter: () => ({ replace, push: vi.fn() })
}))

const { useAuthStore } = await import('~/stores/authStore')
const { resolveAuthReturnPath } = await import('~/utils/auth0Config')

function visit(fullPath: string) {
    fakeRoute.fullPath = fullPath
    fakeRoute.path = fullPath.split('?')[0] ?? fullPath
}

describe('the signed-in page guard', () => {
    beforeEach(() => {
        setActivePinia(createPinia())
        fakeAuth0.isAuthenticated.value = false
        replace.mockClear()
    })

    it('sends a signed-out visitor to sign in, with the page to come back to', async () => {
        visit('/ja-JP/my-page?view=facilities')
        const hasAccess = ref(true)

        await useAuthStore().redirectIfUnauthenticatedUser('/my-page', hasAccess)

        expect(replace).toHaveBeenCalledWith({
            path: '/ja-JP/login',
            query: { returnTo: '/ja-JP/my-page?view=facilities' }
        })
        expect(hasAccess.value).toBe(false)
    })

    it('comes back to the page from the localized login page', async () => {
        visit('/ja-JP/my-page?view=facilities')

        await useAuthStore().redirectIfUnauthenticatedUser('/my-page', ref(true))

        const loginTarget = new URLSearchParams({ returnTo: '/ja-JP/my-page?view=facilities' })
        expect(resolveAuthReturnPath(`/ja-JP/login?${loginTarget.toString()}`)).toBe('/ja-JP/my-page?view=facilities')
    })

    it('lets a signed-in visitor stay', async () => {
        fakeAuth0.isAuthenticated.value = true
        visit('/my-page')
        const hasAccess = ref(false)

        await useAuthStore().redirectIfUnauthenticatedUser('/my-page', hasAccess)

        expect(replace).not.toHaveBeenCalled()
        expect(hasAccess.value).toBe(true)
    })
})
