<template>
    <div
        data-testid="my-page-app"
        class="flex min-h-dvh w-full flex-col bg-primary-bg font-sans text-primary-text md:h-dvh md:overflow-hidden"
    >
        <!--
            Desktop (md+): the shell fits the viewport and only the panels inside it scroll, so the
            window never shows a second scrollbar. Each scrolling panel is `relative`, which keeps
            absolutely positioned screen-reader text inside it.

            Mobile: normal document flow. The page grows and the list rides the document scroll.
        -->
        <TopNav class="shrink-0" />
        <main class="flex flex-1 flex-col md:min-h-0 md:overflow-hidden">
            <slot />
        </main>
    </div>
</template>

<script lang="ts" setup>
</script>
