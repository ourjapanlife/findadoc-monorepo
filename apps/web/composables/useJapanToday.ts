import { onMounted, ref, type Ref } from 'vue'
import { jstDateKey } from '@findadoc/web-base/utils/booking/japanTime'

/**
 * Today's date in Japan ('YYYY-MM-DD'), set only in the browser after mount. Clinic, doctor, and
 * hub pages are prerendered, so a date baked in at build time would be wrong by the time someone
 * reads the page. Until mount it is null, and anything that depends on "today" renders nothing.
 */
export function useJapanToday(): Ref<string | null> {
    const today = ref<string | null>(null)
    onMounted(() => {
        today.value = jstDateKey(new Date())
    })
    return today
}
