<template>
    <ProfilePage
        :username-prop="username"
        :is-owner="false"
    />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import ProfilePage from '~/components/profile/ProfilePage.vue'

const route = useRoute()

// reactive computed username (handles client-side param changes)
const username = computed(() => {
    const p = route.params.username
    const raw = Array.isArray(p) ? p[0] : (p ?? '')
    try {
        return decodeURIComponent(raw as string).trim()
    } catch {
        return (raw as string).trim()
    }
})
</script>
