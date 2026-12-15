import { isLocaleOnlyNavigation } from '@findadoc/web-base/utils/localePath'

type UnsavedMode = 'create' | 'update'

/**
 * The unsaved-changes guard every web app shares. A form registers itself while it is dirty
 * (`useUnsavedChanges`); leaving the page or closing the tab then asks first. "create" wins over
 * "update", because leaving it loses everything rather than some changes. An app that keeps its own
 * dirty flag clears it in an `onDiscard` handler.
 */
export default defineNuxtPlugin({
    name: 'unsaved-changes',
    enforce: 'post',
    setup(nuxtApp) {
        const activeDirtyIds = reactive(new Map<symbol, UnsavedMode>())
        const discardHandlers = new Set<() => void>()
        const isGloballyDirty = computed(() => activeDirtyIds.size > 0)
        const confirmationMode = computed<UnsavedMode>(() =>
            [...activeDirtyIds.values()].includes('create') ? 'create' : 'update')

        function discardAll() {
            activeDirtyIds.clear()
            discardHandlers.forEach(handler => handler())
        }

        window.addEventListener('beforeunload', event => {
            if (isGloballyDirty.value) {
                event.preventDefault()
                // Some browsers show their dialog only when returnValue is set.
                event.returnValue = ''
            }
        })

        let registeredRouterGuard = false
        const registerRouterGuardOnce = () => {
            if (registeredRouterGuard) {
                return
            }
            registeredRouterGuard = true

            const router = nuxtApp.$router
            router.beforeEach((to, from) => {
                if (!isGloballyDirty.value || isLocaleOnlyNavigation(from.fullPath, to.fullPath)) {
                    return true
                }
                const confirm = nuxtApp.$withConfirmation
                if (typeof confirm !== 'function') {
                    return true
                }

                return new Promise<boolean>(resolve => {
                    confirm(() => {
                        discardAll()
                        resolve(true)
                    }, {
                        mode: confirmationMode.value,
                        onCancel: () => resolve(false)
                    })
                })
            })
        }

        nuxtApp.hook('app:mounted', registerRouterGuardOnce)
        queueMicrotask(registerRouterGuardOnce)

        return {
            provide: {
                unsavedChangesRegistry: {
                    register: (id: symbol, mode: UnsavedMode) => activeDirtyIds.set(id, mode),
                    unregister: (id: symbol) => activeDirtyIds.delete(id),
                    clearAll: discardAll,
                    /** Runs after the user discards changes. Returns a function that removes it. */
                    onDiscard: (handler: () => void) => {
                        discardHandlers.add(handler)
                        return () => discardHandlers.delete(handler)
                    }
                }
            }
        }
    }
})
