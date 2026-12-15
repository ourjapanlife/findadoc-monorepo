<template>
    <main
        id="main-content"
        data-testid="moderation-page"
        class="flex w-full flex-1 flex-col gap-3 p-3 md:h-full md:min-h-0 md:gap-4 md:overflow-hidden md:p-4"
    >
        <div class="shrink-0 rounded-xl border border-accent-bg bg-secondary-bg p-3 shadow-sm md:px-5 md:py-4">
            <ModTopbar />
        </div>
        <div class="flex-1 rounded-xl border border-accent-bg bg-secondary-bg shadow-sm md:min-h-0 md:overflow-hidden">
            <ModMainContent />
        </div>
    </main>
</template>

<script setup lang="ts">
import { provideModerationFormValidation } from '~/composables/useModerationFormValidation'
import { useModerationScreenStore } from '~/stores/moderationScreenStore'

// The topbars submit and the forms show the errors, so the failed-submit state lives here.
const moderationForm = provideModerationFormValidation()
const moderationScreenStore = useModerationScreenStore()
const route = useRoute()

watch(() => [route.fullPath, moderationScreenStore.activeScreen], moderationForm.reset)
</script>
