<template>
    <h2
        class="mod-kind"
        :class="kind === 'facility' ? 'mod-kind-facility' : 'mod-kind-healthcare'"
    >
        <span
            class="size-2 rounded-full"
            :class="kind === 'facility' ? 'bg-primary' : 'bg-accent'"
            aria-hidden="true"
        />
        {{ label }}
    </h2>
</template>

<script setup lang="ts">
defineProps<{
    kind: 'facility' | 'healthcare'
    label: string
}>()
</script>
