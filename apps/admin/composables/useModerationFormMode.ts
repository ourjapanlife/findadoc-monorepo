import { computed, inject, onBeforeUnmount, provide, ref, watch, type InjectionKey, type Ref } from 'vue'
import { useModerationFormValidation } from '~/composables/useModerationFormValidation'

const moderationFormEditingKey: InjectionKey<Ref<boolean>> = Symbol('moderationFormEditing')

/**
 * Forms that already have saved data start in preview. Create forms stay editable.
 * A failed submit switches to edit so the moderator can fix the fields it names.
 */
export function provideModerationFormEditing(initial = false): Ref<boolean> {
    const editing = ref(initial)
    provide(moderationFormEditingKey, editing)

    const form = useModerationFormValidation()
    watch(() => form.attempts.value, () => {
        editing.value = true
    })
    watch(editing, value => {
        form.editing.value = value
    }, { immediate: true })
    onBeforeUnmount(() => {
        form.editing.value = null
    })
    return editing
}

export function useModerationFormEditingSource(): Ref<boolean> | null {
    return inject(moderationFormEditingKey, null)
}

/** True when the moderator can type. A missing provider means a create form. */
export function useModerationFormEditing() {
    const editing = useModerationFormEditingSource()
    return computed(() => editing?.value ?? true)
}
