import { describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { moderationFacilityPath, moderationHealthcareProfessionalPath } from '~/utils/moderationUtils'

async function routerAt(path: string) {
    const router = createRouter({
        history: createMemoryHistory(),
        routes: [{ path: '/:pathMatch(.*)*', component: { template: '<div />' } }]
    })
    await router.push(path)
    return router
}

describe('moderation edit paths', () => {
    it('keeps the locale of the current page', async () => {
        const router = await routerAt('/ja-JP/my-page/edit-submission/abc')

        expect(moderationFacilityPath(router, 'f1')).toBe('/ja-JP/my-page/edit-facility/f1')
        expect(moderationHealthcareProfessionalPath(router, 'p1')).toBe('/ja-JP/my-page/edit-healthcare-professional/p1')
    })

    it('has no prefix on an English page', async () => {
        const router = await routerAt('/my-page/edit-submission/abc')

        expect(moderationHealthcareProfessionalPath(router, 'p1')).toBe('/my-page/edit-healthcare-professional/p1')
    })
})
