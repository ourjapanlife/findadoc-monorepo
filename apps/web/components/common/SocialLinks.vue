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
                rel="noopener noreferrer"
                :title="link.name"
                class="inline-flex size-11 items-center justify-center rounded-lg
                       text-primary-text-muted transition-colors hover:text-primary"
            >
                <component
                    :is="link.icon"
                    class="size-5 fill-current"
                    aria-hidden="true"
                />
                <span class="sr-only">{{ `${link.name} ${t('common.opensInNewTab')}` }}</span>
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
import {
    BLUESKY_PROFILE_URL,
    INSTAGRAM_PROFILE_URL,
    LINKEDIN_ORGANIZATION_URL,
    THREADS_PROFILE_URL,
    X_PROFILE_URL
} from '@findadoc/web-base/utils/site'

const { t } = useI18n()

const socialLinks = [
    { name: 'Threads', url: THREADS_PROFILE_URL, icon: SVGThreadsIcon },
    { name: 'X', url: X_PROFILE_URL, icon: SVGXIcon },
    { name: 'Bluesky', url: BLUESKY_PROFILE_URL, icon: SVGBlueskyIcon },
    { name: 'Instagram', url: INSTAGRAM_PROFILE_URL, icon: SVGInstagramIcon },
    { name: 'LinkedIn', url: LINKEDIN_ORGANIZATION_URL, icon: SVGLinkedinIcon }
]
</script>
