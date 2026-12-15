import { computed, ref } from 'vue'

/**
 * Tracks the one request a set of buttons has in flight. While it runs, `pending` is true so
 * every button can be disabled and the one that was pressed can show a spinner (`isPending`).
 * A second press while a request runs is ignored, so a slow save cannot be sent twice.
 */
export function usePendingAction() {
    const pendingKey = ref<string | null>(null)
    const pending = computed(() => pendingKey.value !== null)

    function isPending(key: string): boolean {
        return pendingKey.value === key
    }

    // Only `run` sets the key, and a second run returns before it does, so this reset is not a race.
    function release() {
        pendingKey.value = null
    }

    async function run<T>(key: string, action: () => Promise<T>): Promise<T | undefined> {
        if (pendingKey.value !== null) {
            return undefined
        }
        pendingKey.value = key
        try {
            return await action()
        } finally {
            release()
        }
    }

    return { pending, isPending, run }
}
