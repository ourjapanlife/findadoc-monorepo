import { onMounted, ref, type Ref } from 'vue'

/**
 * False on the server and during hydration, true once the component has mounted. Gate markup that
 * depends on browser-only state (the Auth0 session) on it, so the first client render matches the
 * prerendered HTML and Vue does not report a hydration mismatch.
 */
export function useHasMounted(): Ref<boolean> {
    const hasMounted = ref(false)
    onMounted(() => {
        hasMounted.value = true
    })
    return hasMounted
}
