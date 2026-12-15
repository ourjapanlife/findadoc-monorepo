import { onMounted, onUnmounted, ref, type Ref } from 'vue'
import { japanMoment, type JapanMoment } from '@findadoc/web-base/utils/searchOpenTime'

const REFRESH_MS = 60 * 1000

/**
 * The current date and time in Japan, read in the browser after mount and every minute, so "open now"
 * stays true while the page is open. Null on the server and before mount: /search is prerendered.
 */
export function useJapanNow(): Ref<JapanMoment | null> {
    const now = ref<JapanMoment | null>(null)
    let timer: ReturnType<typeof setInterval> | undefined
    onMounted(() => {
        now.value = japanMoment(new Date())
        timer = setInterval(() => {
            now.value = japanMoment(new Date())
        }, REFRESH_MS)
    })
    onUnmounted(() => {
        if (timer !== undefined) {
            clearInterval(timer)
        }
    })
    return now
}
