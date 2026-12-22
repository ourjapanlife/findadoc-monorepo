<template>
    <section
        data-testid="terms-page"
        class="page-section"
    >
        <div class="page-container-narrow flex flex-col gap-8">
            <header class="flex flex-col gap-3">
                <h1
                    data-testid="terms-heading"
                    class="page-title-sm"
                >
                    {{ t('termsPage.heading') }}
                </h1>
                <p class="text-lg text-primary-text-muted">
                    {{ t('termsPage.subheading') }}
                </p>
                <p
                    data-testid="terms-governing-language"
                    class="text-sm text-primary-text-muted"
                >
                    {{ t('legalPages.japaneseGoverns') }}
                </p>
            </header>

            <div class="prose-legal *:first:mt-0">
                <template
                    v-for="block in blocks"
                    :key="block.keypath"
                >
                    <h2 v-if="block.kind === 'h2'">
                        {{ t(block.keypath) }}
                    </h2>
                    <h3 v-else-if="block.kind === 'h3'">
                        {{ t(block.keypath) }}
                    </h3>
                    <i18n-t
                        v-else
                        :keypath="block.keypath"
                        tag="p"
                        scope="global"
                    >
                        <template #privacyLink>
                            <NuxtLink
                                :to="linkTo('/privacypolicy')"
                                data-testid="terms-privacy-link"
                            >{{ t('termsPage.privacyLink') }}</NuxtLink>
                        </template>
                        <template #email>
                            <a :href="CONTACT_MAILTO">{{ CONTACT_EMAIL }}</a>
                        </template>
                    </i18n-t>
                </template>
            </div>
        </div>
    </section>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useLocaleLink } from '~/composables/useLocaleLink'
import { CONTACT_EMAIL, CONTACT_MAILTO } from '@findadoc/web-base/utils/site'
import { termsBlocks } from '~/utils/termsOfService'

const { t } = useI18n()
const { linkTo } = useLocaleLink()

const blocks = termsBlocks()
</script>
