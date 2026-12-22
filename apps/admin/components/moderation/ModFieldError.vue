<template>
    <p
        :id="id"
        class="field-error min-h-5"
        :class="message === undefined ? 'invisible' : ''"
        :data-testid="message === undefined ? undefined : 'mod-field-error'"
    >
        {{ message }}
    </p>
</template>

<script setup lang="ts">
/** The inline error under a moderation control. Its id is the control's `aria-describedby`. */
defineProps<{
    id: string
    message?: string
}>()
</script>
