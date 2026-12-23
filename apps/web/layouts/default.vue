<template>
    <div class="flex min-h-dvh w-full flex-col bg-primary-bg font-sans text-primary-text">
        <!-- Normal document flow: the page scrolls, and the footer sits after the content. -->
        <SkipLink />
        <TopNav class="shrink-0" />
        <!-- Reads localStorage and today's date, so it only renders in the browser. -->
        <ClientOnly>
            <PolicyNotice />
        </ClientOnly>

        <main
            :id="MAIN_CONTENT_ID"
            tabindex="-1"
            class="flex-1 focus:outline-none"
        >
            <slot />
        </main>

        <Footer class="shrink-0" />
    </div>
</template>

<script setup lang="ts">
import { MAIN_CONTENT_ID } from '~/utils/mainContent'
</script>
