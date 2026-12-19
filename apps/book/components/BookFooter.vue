<template>
    <footer
        class="shrink-0 border-t border-accent-bg"
        data-testid="book-footer"
    >
        <div class="p-6 landscape:px-12">
            <div
                class="page-container flex flex-col items-center gap-4
                    landscape:flex-row landscape:justify-between"
            >
                <a
                    :href="siteUrl('/', String(locale))"
                    class="inline-flex items-center gap-3 text-sm text-primary-text-muted
                        transition-colors hover:text-primary"
                    data-testid="book-footer-credit"
                >
                    <FindadocLogo
                        class="size-8 fill-primary"
                        aria-hidden="true"
                    />
                    <span>{{ t('bookApp.poweredBy', { name: t('common.siteName') }) }}</span>
                </a>
                <div class="flex flex-wrap items-center justify-center gap-4">
                    <a
                        :href="siteUrl('/privacypolicy', String(locale))"
                        class="text-sm text-primary-text-muted transition-colors hover:text-primary"
                        data-testid="book-footer-privacy"
                    >{{ t('bookApp.privacy') }}</a>
                    <a
                        :href="siteUrl('/terms', String(locale))"
                        class="text-sm text-primary-text-muted transition-colors hover:text-primary"
                        data-testid="book-footer-terms"
                    >{{ t('bookApp.terms') }}</a>
                    <ThemeManager />
                </div>
            </div>
        </div>
    </footer>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { siteUrl } from '~/utils/siteLinks'

/**
 * "Powered by Find a Doc, Japan" with the site's privacy policy and terms, which cover booking.
 * The book app loads no analytics, so it has no cookie settings.
 */
const { t, locale } = useI18n()
</script>
