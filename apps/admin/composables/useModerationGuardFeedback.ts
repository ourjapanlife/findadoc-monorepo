import type { AppToast } from '@findadoc/web-base/composables/useAppToast'
import { translatedFormError } from '@findadoc/web-base/utils/formErrorMessage'
import type { ModerationFormContext } from '~/composables/useModerationFormValidation'

/** Toasts the translated sentence and returns true when the action should stop. */
export function guardWithErrorToast(
    shouldBlock: boolean,
    toast: AppToast,
    t: (translatableString: string) => string | undefined,
    translationKey: string
): boolean {
    if (!shouldBlock) {
        return false
    }

    toast.error(translatedFormError(t, translationKey))
    return true
}

/** Like guardWithErrorToast, and runs onBlocked after the toast when the action stops. */
export async function guardWithErrorToastAndEffect(
    shouldBlock: boolean,
    toast: AppToast,
    t: (translatableString: string) => string | undefined,
    translationKey: string,
    onBlocked: () => void | Promise<void>
): Promise<boolean> {
    if (!guardWithErrorToast(shouldBlock, toast, t, translationKey)) {
        return false
    }

    await onBlocked()
    return true
}

/**
 * Stops a submit whose fields are invalid. The form lists and focuses them; the toast says why only
 * when no visible field shows the problem, so it does not repeat the summary.
 */
export async function guardWithFieldErrors(
    shouldBlock: boolean,
    form: ModerationFormContext,
    toast: AppToast,
    t: (translatableString: string) => string | undefined,
    translationKey: string
): Promise<boolean> {
    if (!shouldBlock) {
        return false
    }
    if (!await form.showErrors()) {
        toast.error(translatedFormError(t, translationKey))
    }
    return true
}
