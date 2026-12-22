<template>
    <ul
        :aria-label="t('footer.followUs')"
        class="m-0 -ml-3 flex list-none flex-wrap p-0"
        data-testid="social-links"
    >
        <li
            v-for="link in socialLinks"
            :key="link.name"
        >
            <NuxtLink
                :to="link.url"
                target="_blank"
                rel="noopener"
                :aria-label="link.name"
                :title="link.name"
                class="inline-flex h-11 w-11 items-center justify-center rounded-lg
                       text-primary-text-muted transition-colors hover:text-primary"
            >
                <component
                    :is="link.icon"
                    class="h-5 w-5 fill-current"
                    aria-hidden="true"
                />
            </NuxtLink>
        </li>
    </ul>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import SVGBlueskyIcon from '~/assets/icons/social-bluesky.svg'
import SVGInstagramIcon from '~/assets/icons/social-instagram.svg'
import SVGLinkedinIcon from '~/assets/icons/social-linkedin-mono.svg'
import SVGThreadsIcon from '~/assets/icons/social-threads.svg'
import SVGXIcon from '~/assets/icons/social-x.svg'

const { t } = useI18n()

const socialLinks = [
    { name: 'Threads', url: 'https://www.threads.com/@findadoc_japan', icon: SVGThreadsIcon },
    { name: 'X', url: 'https://x.com/findadoc_japan', icon: SVGXIcon },
    { name: 'Bluesky', url: 'https://bsky.app/profile/findadoc-japan.bsky.social', icon: SVGBlueskyIcon },
    { name: 'Instagram', url: 'https://www.instagram.com/findadoc_japan/', icon: SVGInstagramIcon },
    { name: 'LinkedIn', url: 'https://www.linkedin.com/company/find-a-doc-japan/', icon: SVGLinkedinIcon }
]
</script>
