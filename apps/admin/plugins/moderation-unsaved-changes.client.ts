import type { Pinia } from 'pinia'
import { useModerationSubmissionUnsavedStore } from '~/stores/moderationSubmissionUnsavedStore'

/** Discarding changes from the leave prompt also clears the submission form's dirty flag. */
export default defineNuxtPlugin({
    name: 'moderation-unsaved-changes',
    dependsOn: ['unsaved-changes'],
    setup(nuxtApp) {
        const store = useModerationSubmissionUnsavedStore(nuxtApp.$pinia as Pinia)
        nuxtApp.$unsavedChangesRegistry.onDiscard(() => store.setEditSubmissionFormDirty(false))
    }
})
