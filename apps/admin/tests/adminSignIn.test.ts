import { describe, expect, it, vi } from 'vitest'
import { singleFlight, startSignIn } from '../utils/adminSignIn'

describe('startSignIn', () => {
    it('reports success when the redirect starts', async () => {
        const redirect = vi.fn(() => Promise.resolve())

        await expect(startSignIn(redirect)).resolves.toBe(true)
        expect(redirect).toHaveBeenCalledOnce()
    })

    it('reports failure instead of throwing when the redirect is rejected', async () => {
        const redirect = vi.fn(() => Promise.reject(new Error('storage blocked')))

        await expect(startSignIn(redirect)).resolves.toBe(false)
    })
})

describe('singleFlight', () => {
    it('starts one load while a load is pending', async () => {
        let finish = () => {}
        const load = vi.fn(() => new Promise<void>(resolve => {
            finish = resolve
        }))
        const run = singleFlight(load)

        const first = run()
        const second = run()
        finish()
        await Promise.all([first, second])

        expect(load).toHaveBeenCalledOnce()
    })

    it('starts a new load after the last one settled', async () => {
        const load = vi.fn(() => Promise.reject(new Error('offline')))
        const run = singleFlight(load)

        await expect(run()).rejects.toThrow('offline')
        await expect(run()).rejects.toThrow('offline')

        expect(load).toHaveBeenCalledTimes(2)
    })
})
