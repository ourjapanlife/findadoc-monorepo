<template>
    <header
        data-testid="book-header"
        class="sticky top-0 z-30 w-full border-b border-accent-bg bg-primary-bg/90 backdrop-blur-md"
    >
        <div class="px-6 landscape:px-12">
            <div class="page-container flex min-h-16 items-center justify-between gap-4 py-2">
                <a
                    :href="homeUrl"
                    class="group flex shrink-0 items-center gap-2 rounded-lg"
                    data-testid="book-site-link"
                >
                    <FindadocLogo
                        class="size-9 shrink-0 fill-primary transition-colors group-hover:fill-primary-hover"
                        aria-hidden="true"
                    />
                    <span
                        class="text-base leading-none font-semibold text-primary transition-colors
                            group-hover:text-primary-hover"
                    >
                        {{ t('common.siteName') }}
                    </span>
                </a>
                <BookLocalePicker v-if="localeSelector" />
            </div>
        </div>
    </header>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { siteUrl } from '~/utils/siteLinks'

/** Find a Doc's own header, for a clinic with no branding. The logo goes back to the site. */
defineProps<{
    /** Show the language picker. The Book form has its own. */
    localeSelector: boolean
}>()

const { t, locale } = useI18n()
const homeUrl = computed(() => siteUrl('/', String(locale.value)))
</script>
