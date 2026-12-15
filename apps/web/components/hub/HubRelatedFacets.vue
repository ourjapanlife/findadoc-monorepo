<template>
    <nav
        v-if="items.length"
        class="flex flex-col gap-3"
        :aria-label="heading"
        :data-testid="testId"
    >
        <h2 class="text-lg font-semibold text-primary-text">
            {{ heading }}
        </h2>
        <ul class="m-0 flex list-none flex-wrap gap-2 p-0">
            <li
                v-for="item in items"
                :key="item.path"
            >
                <NuxtLink
                    :to="localizedPath(item.path, localeCodeFromPath(route.path))"
                    class="chip h-auto min-h-8 max-w-full px-3 py-1 text-sm whitespace-normal"
                    @click="onRelated"
                >
                    {{ item.label }}
                </NuxtLink>
            </li>
        </ul>
    </nav>
</template>

<script setup lang="ts">
import { useRoute } from 'vue-router'
import { useUmami } from '~/composables/useUmamiTracking'
import type { EventProps } from '~/utils/analyticsEvents'
import { localeCodeFromPath, localizedPath } from '@findadoc/web-base/utils/localePath'

const props = defineProps<{
    heading: string
    items: { path: string, label: string }[]
    testId: string
    kind?: EventProps['Related clicked']['kind']
    from?: EventProps['Related clicked']['from']
}>()

const { track } = useUmami()
// Items carry the unprefixed directory path; the link stays in the reader's locale.
const route = useRoute()

function onRelated() {
    const kind = props.kind
    const from = props.from
    if (!kind || !from) return
    track('Related clicked', { kind, from })
}
</script>
