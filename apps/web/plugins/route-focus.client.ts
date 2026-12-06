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
        focusPending = failure === undefined && shouldFocusMainAfterNavigation(to, from)
    })
    nuxtApp.hook('page:finish', () => {
        if (focusPending) {
            focusPending = false
            focusMainContent(document)
        }
    })
})
