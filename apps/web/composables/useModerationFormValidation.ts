import {
    computed,
    inject,
    nextTick,
    onBeforeUnmount,
    onMounted,
    provide,
    ref,
    shallowReactive,
    toValue,
    useId,
    type ComputedRef,
    type InjectionKey,
    type MaybeRefOrGetter,
    type Ref
} from 'vue'

/** When a field re-checks itself before a submit: as the value changes once touched, or only on blur. */
export type ModerationFieldValidateOn = 'blur' | 'input'

type RegisteredField = {
    label: () => string
    error: () => string | undefined
}

export type ModerationFormInvalidField = {
    id: string
    label: string
    message: string
}

export type ModerationFormContext = {
    /** True after a submit failed. Every registered field then shows its error. */
    attempted: Ref<boolean>
    /** Counts failed submits, so a form in preview can switch to edit. */
    attempts: Ref<number>
    /** The form's mode, mirrored up so the topbar can explain a disabled Update. Null when no form owns one. */
    editing: Ref<boolean | null>
    invalidFields: ComputedRef<ModerationFormInvalidField[]>
    register: (id: string, field: RegisteredField) => void
    unregister: (id: string) => void
    /** Shows every error and focuses the first. False when no visible field is invalid. */
    showErrors: () => Promise<boolean>
    /** Re-reads which fields are on screen, after a section was shown or hidden. */
    refreshLayout: () => void
    reset: () => void
}

const moderationFormContextKey: InjectionKey<ModerationFormContext> = Symbol('moderationFormContext')

/** True when something between the element and the section hides it (v-show, preview-only CSS). */
function hiddenWithin(element: HTMLElement, section: HTMLElement): boolean {
    for (let node: HTMLElement | null = element; node && node !== section; node = node.parentElement) {
        if (node.hidden || getComputedStyle(node).display === 'none') {
            return true
        }
    }
    return false
}

/**
 * On screen, or only folded away in a collapsed section that is itself shown. Opening the
 * section shows that field, so it still counts for a submit.
 */
function isShown(element: HTMLElement): boolean {
    if (element.getClientRects().length > 0) {
        return true
    }
    const section = element.parentElement?.closest('details')
    if (!section || section.open) {
        return false
    }
    return !hiddenWithin(element, section) && isShown(section)
}

function isDisabled(element: HTMLElement | null): boolean {
    return element !== null && 'disabled' in element && element.disabled === true
}

function byDocumentOrder(first: { id: string }, second: { id: string }): number {
    const a = document.getElementById(first.id)
    const b = document.getElementById(second.id)
    if (!a || !b || a === b) {
        return 0
    }
    return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
}

function createModerationFormContext(): ModerationFormContext {
    const attempted = ref(false)
    const attempts = ref(0)
    const editing = ref<boolean | null>(null)
    const fields = shallowReactive(new Map<string, RegisteredField>())
    // Visibility is read from the DOM, which Vue does not track. Bumped once the fields have rendered.
    const layoutRevision = ref(0)

    const invalidFields = computed(() => {
        void layoutRevision.value
        const invalid: ModerationFormInvalidField[] = []
        for (const [id, field] of fields) {
            const message = field.error()
            const element = import.meta.client ? document.getElementById(id) : null
            // A field hidden by its section (a linked facility, an online clinic) is not part of this submit.
            if (message !== undefined && element && isShown(element)) {
                invalid.push({ id, label: field.label(), message })
            }
        }
        return invalid.sort(byDocumentOrder)
    })

    async function showErrors() {
        attempted.value = true
        attempts.value += 1
        // Preview switches to edit on the attempt, so wait for the fields to render before focusing.
        await nextTick()
        await nextTick()
        layoutRevision.value += 1
        const invalid = invalidFields.value
        if (!invalid.length) {
            return false
        }
        // A disabled control (a city list still loading) cannot take focus, so the next field does.
        const focusable = invalid.find(field => !isDisabled(document.getElementById(field.id)))
        focusModerationField(focusable?.id ?? MODERATION_FORM_SUMMARY_ID)
        return true
    }

    return {
        attempted,
        attempts,
        editing,
        invalidFields,
        register: (id, field) => fields.set(id, field),
        unregister: id => fields.delete(id),
        showErrors,
        refreshLayout: () => {
            layoutRevision.value += 1
        },
        reset: () => {
            attempted.value = false
        }
    }
}

/** The error summary's id. Focus goes there when the field to fix cannot take focus yet. */
export const MODERATION_FORM_SUMMARY_ID = 'mod-form-error-summary-box'

/** Opens the collapsed sections around one field and focuses it, or the summary if the field is disabled. */
export function focusModerationField(id: string) {
    const target = document.getElementById(id)
    const element = isDisabled(target) ? document.getElementById(MODERATION_FORM_SUMMARY_ID) : target
    if (!element) {
        return
    }
    for (let section = element.closest('details'); section; section = section.parentElement?.closest('details') ?? null) {
        section.open = true
    }
    element.focus()
}

/** Gives the topbars and the forms below this component one shared failed-submit state. */
export function provideModerationFormValidation(): ModerationFormContext {
    const context = createModerationFormContext()
    provide(moderationFormContextKey, context)
    return context
}

/** The page's form context. Outside a provider (a component test) it is a context of its own. */
export function useModerationFormValidation(): ModerationFormContext {
    return inject(moderationFormContextKey, null) ?? createModerationFormContext()
}

export type ModerationFormFieldOptions = {
    /** Reuse a control's existing id. A new one comes from useId() otherwise. */
    id?: string
    label: MaybeRefOrGetter<string>
    required?: MaybeRefOrGetter<boolean>
    /** 'input' (default): live once touched. 'blur': re-checked only when the field loses focus. */
    validateOn?: MaybeRefOrGetter<ModerationFieldValidateOn | undefined>
    /** The message while the value is invalid, undefined while it is valid. */
    error: () => string | undefined
}

/**
 * One moderation control's accessible error state. Bind `controlAttributes` on the input, call
 * `touch` on blur, and render the message in an element with `errorId` while `visibleError` is set.
 * The field shows its error after its first blur or after a failed submit, and joins the error summary.
 */
export function useModerationFormField(options: ModerationFormFieldOptions) {
    const context = useModerationFormValidation()
    const generatedId = useId()
    const id = options.id ?? generatedId
    const errorId = `${id}-error`
    const touched = ref(false)
    const blurredError = ref<string | undefined>(undefined)

    const visibleError = computed(() => {
        if (!touched.value && !context.attempted.value) {
            return undefined
        }
        if (toValue(options.validateOn) === 'blur' && !context.attempted.value) {
            return blurredError.value
        }
        return options.error()
    })

    const controlAttributes = computed(() => ({
        'aria-invalid': visibleError.value === undefined ? undefined : 'true' as const,
        'aria-describedby': visibleError.value === undefined ? undefined : errorId,
        'aria-required': toValue(options.required) ? 'true' as const : undefined
    }))

    function touch() {
        touched.value = true
        blurredError.value = options.error()
    }

    onMounted(() => {
        context.register(id, { label: () => toValue(options.label), error: options.error })
    })
    onBeforeUnmount(() => {
        context.unregister(id)
    })

    return { id, errorId, visibleError, controlAttributes, touch }
}
