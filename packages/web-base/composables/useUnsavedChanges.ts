import { stableStringify } from '@findadoc/web-base/utils/stableStringify'
import type { Ref } from 'vue'

type Equivalence<T> = (entityOne: T, entityTwo: T) => boolean

interface Config<T> {
    /** Component-owned form state. Composable syncs from this (initial + watch)
   * so the same logic is not repeated in every consumer. */
    data: {
        source: Ref<T>
        startDirty?: boolean
        equivalence?: Equivalence<T>
    }
    onClose?: () => void
    onCancel?: () => void
    mode: 'create' | 'update'
}

const defaultEquivalence = <T>(): Equivalence<T> =>
    (entityOne, entityTwo) => stableStringify(entityOne) === stableStringify(entityTwo)

// Deep-clone to produce an immutable baseline that won't share identity with reactive proxies.
const snapshot = <V>(val: V): V => JSON.parse(stableStringify(val ?? null)) as V

/**
 * Tracks whether a form differs from its saved state. While it does, the unsaved-changes plugin
 * asks before the page is left; `tryLeave` asks before a button leaves the form.
 */
export const useUnsavedChanges = <T>(config: Config<T>) => {
    const { $unsavedChangesRegistry } = useNuxtApp()
    const instanceId = Symbol('unsaved-changes-instance')

    const eq = config.data.equivalence ?? defaultEquivalence<T>()
    const initialValue = config.data.source.value

    // null === dirty (no committed baseline)
    const committedValue = ref<T | null>(
        (config.data.startDirty ?? false) ? null : snapshot(initialValue)
    ) as Ref<T | null>

    const makeDirty = () => {
        committedValue.value = null
    }

    const makeNonDirty = () => {
        committedValue.value = snapshot(config.data.source.value)
    }

    const isDirty = computed(() => {
        const committed = committedValue.value
        if (committed === null) return true
        return !eq(config.data.source.value, committed)
    })

    watch(isDirty, dirty => {
        if (dirty) {
            $unsavedChangesRegistry.register(instanceId, config.mode)
        } else {
            $unsavedChangesRegistry.unregister(instanceId)
        }
    }, { flush: 'sync', immediate: true })

    onUnmounted(() => {
        $unsavedChangesRegistry.unregister(instanceId)
    })

    const tryLeave = (onLeave: () => void | Promise<void>) => {
        if (isDirty.value) {
            useNuxtApp().$withConfirmation(() => {
                makeNonDirty()
                void onLeave()
            }, {
                mode: config.mode,
                onCancel: config.onCancel
            })
        } else {
            void onLeave()
        }
    }

    const tryClose = () => {
        if (config.onClose) {
            tryLeave(config.onClose)
        }
    }

    return {
        tryClose,
        tryLeave,
        isDirty,
        makeDirty,
        makeNonDirty
    }
}
