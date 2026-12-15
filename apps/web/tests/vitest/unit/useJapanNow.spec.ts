import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, type Ref } from 'vue'
import { useJapanNow } from '~/composables/useJapanNow'
import type { JapanMoment } from '@findadoc/web-base/utils/searchOpenTime'

function mountClock() {
    let now: Ref<JapanMoment | null> | undefined
    const wrapper = mount(defineComponent({
        setup() {
            now = useJapanNow()
            return () => h('div')
        }
    }))
    if (!now) {
        throw new Error('useJapanNow did not run')
    }
    return { wrapper, now }
}

describe('useJapanNow', () => {
    beforeEach(() => {
        vi.useFakeTimers()
        // Monday 2026-12-07 13:00 in Japan.
        vi.setSystemTime(new Date('2026-12-07T04:00:00Z'))
    })

    afterEach(() => {
        vi.useRealTimers()
    })

    it('reads the time in Japan on mount', () => {
        const { now } = mountClock()
        expect(now.value).toEqual({ dateKey: '2026-12-07', minutes: 13 * 60 })
    })

    it('moves forward every minute while mounted', () => {
        const { now } = mountClock()
        vi.advanceTimersByTime(60 * 1000)
        expect(now.value?.minutes).toBe(13 * 60 + 1)
    })

    it('stops the clock on unmount', () => {
        const { wrapper, now } = mountClock()
        wrapper.unmount()
        expect(vi.getTimerCount()).toBe(0)
        vi.advanceTimersByTime(5 * 60 * 1000)
        expect(now.value?.minutes).toBe(13 * 60)
    })
})
