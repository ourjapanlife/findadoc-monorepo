<template>
    <div
        data-testid="my-page-app"
        class="flex min-h-dvh w-full flex-col bg-primary-bg font-sans text-primary-text md:h-dvh"
    >
        <!--
            Desktop (md+): viewport-locked app shell with an internally scrolling main —
            sidebar and list share one screen.

            Mobile: normal document flow. The old h-dvh + overflow-hidden shell stacked the
            access panel above the list and clipped both, so facilities and submissions sat
            below the fold with nothing to scroll. min-h-dvh lets the page grow; the list
            rides the document scroll.
        -->
        <SkipLink />
        <TopNav class="shrink-0" />
        <main
            :id="MAIN_CONTENT_ID"
            tabindex="-1"
            class="flex flex-1 flex-col focus:outline-none md:min-h-0 md:overflow-hidden"
        >
            <slot />
        </main>
    </div>
</template>

<script lang="ts" setup>
import { MAIN_CONTENT_ID } from '~/utils/mainContent'
</script>
