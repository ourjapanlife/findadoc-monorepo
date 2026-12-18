<template>
    <main
        :id="MAIN_CONTENT_ID"
        class="page-container-narrow page-section"
        :aria-busy="busy"
        data-testid="clinics-notice"
    >
        <h1 class="page-title-sm">
            {{ title }}
        </h1>
        <p class="section-lead mt-2">
            {{ message }}
        </p>
        <slot />
    </main>
</template>

<script setup lang="ts">
import { MAIN_CONTENT_ID } from '~/utils/mainContent'

defineProps<{
    title: string
    message: string
    busy?: boolean
}>()
</script>
