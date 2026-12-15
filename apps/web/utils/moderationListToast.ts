import { appToastManager, TOAST_DURATION_MS } from '@findadoc/web-base/composables/useAppToast'
import { useTranslation } from '@findadoc/web-base/composables/useTranslation'
import { translatedFormError } from '@findadoc/web-base/utils/formErrorMessage'

/** A list load failed. The sentence is translated, and a missing key stays off the screen. */
export function toastModerationLoadError(messageKey: string) {
    appToastManager.add({
        title: useTranslation('toast.dangerTitle'),
        description: translatedFormError(useTranslation, messageKey),
        status: 'danger',
        type: 'foreground',
        duration: TOAST_DURATION_MS
    })
}
