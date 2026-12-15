<template>
    <main
        id="main-content"
        class="page-container-narrow page-section"
        :aria-busy="busy"
        data-testid="admin-notice"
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
defineProps<{
    title: string
    message: string
    busy?: boolean
}>()
</script>
