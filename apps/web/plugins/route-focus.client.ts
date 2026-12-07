import { defineNuxtPlugin, useRouter } from '#app'
import { focusMainContent, shouldFocusMainAfterNavigation } from '~/utils/routeFocus'

/**
 * After a client navigation to a new page, focus moves to `<main>` once the page has rendered.
 * `<NuxtRouteAnnouncer>` in app.vue reads the new title out; this puts the keyboard where the
 * new content starts.
 */
export default defineNuxtPlugin(nuxtApp => {
    let focusPending = false
    useRouter().afterEach((to, from, failure) => {
        // A navigation that does not move focus leaves an earlier request waiting for its page.
        if (failure === undefined && shouldFocusMainAfterNavigation(to, from)) {
            focusPending = true
        }
    })
    nuxtApp.hook('page:finish', () => {
        if (focusPending) {
            focusPending = false
            focusMainContent(document)
        }
    })
})
