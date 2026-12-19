<template>
    <nav
        :aria-label="label"
        data-testid="clinic-dashboard-nav"
    >
        <!-- A phone with many tabs: one button names the open tab and lists the rest by group. -->
        <div
            v-if="usesMenu"
            v-close-on-outside-click="{ onOutside: close, when: () => isOpen }"
            class="relative md:hidden"
        >
            <button
                ref="menuButtonRef"
                type="button"
                class="flex h-12 w-full items-center justify-between gap-3 rounded-lg border border-accent-bg
                    bg-secondary-bg px-4 text-left font-semibold text-primary-text transition-colors
                    hover:border-primary"
                :aria-expanded="isOpen"
                :aria-controls="menuId"
                data-testid="clinic-dashboard-section-menu"
                @click="isOpen = !isOpen"
                @keydown.esc="close"
            >
                <span class="flex min-w-0 flex-col">
                    <span class="text-xs font-medium text-primary-text-muted">{{ currentGroupLabel }}</span>
                    <span class="truncate">{{ currentLabel }}</span>
                </span>
                <svg
                    class="size-5 shrink-0 stroke-primary-text-muted transition-transform"
                    :class="{ 'rotate-180': isOpen }"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                >
                    <path d="m6 9 6 6 6-6" />
                </svg>
            </button>
            <div
                v-if="isOpen"
                :id="menuId"
                class="absolute inset-x-0 top-full z-20 mt-2 flex flex-col gap-3 rounded-xl border border-accent-bg
                    bg-secondary-bg p-2 shadow-overlay"
                @keydown.esc="closeAndFocus"
            >
                <div
                    v-for="group in groups"
                    :key="group.id"
                    class="flex flex-col"
                >
                    <p class="px-3 pt-1 pb-1.5 text-xs font-semibold tracking-wide text-primary-text-muted uppercase">
                        {{ t(`clinicDashboard.tabGroups.${group.id}`) }}
                    </p>
                    <ul class="flex flex-col gap-0.5">
                        <li
                            v-for="item in group.tabs"
                            :key="item.id"
                        >
                            <NuxtLink
                                :to="{ query: { tab: item.id } }"
                                class="flex h-11 items-center rounded-lg px-3 font-medium transition-colors"
                                :class="isCurrent(item.id)
                                    ? 'bg-primary/10 text-primary-hover'
                                    : 'text-primary-text hover:bg-accent-bg/60'"
                                :aria-current="isCurrent(item.id) ? 'page' : undefined"
                                :data-testid="`clinic-dashboard-menu-tab-${item.id}`"
                                @click="close"
                            >
                                {{ item.label }}
                            </NuxtLink>
                        </li>
                    </ul>
                </div>
            </div>
        </div>

        <!-- Wider screens, and a phone with few tabs: one row, with a rule between the groups. -->
        <ul
            class="flex items-stretch gap-1 overflow-x-auto border-b border-accent-bg"
            :class="{ 'max-md:hidden': usesMenu }"
        >
            <template
                v-for="(group, groupIndex) in groups"
                :key="group.id"
            >
                <li
                    v-if="groupIndex > 0"
                    aria-hidden="true"
                    class="mx-2 my-2.5 w-px shrink-0 bg-accent-bg"
                />
                <li
                    v-for="item in group.tabs"
                    :key="item.id"
                    class="shrink-0"
                >
                    <NuxtLink
                        :to="{ query: { tab: item.id } }"
                        class="-mb-px flex h-11 items-center border-b-2 px-3 font-semibold whitespace-nowrap
                            transition-colors"
                        :class="isCurrent(item.id)
                            ? 'border-primary text-primary'
                            : 'border-transparent text-primary-text-muted hover:border-accent-bg hover:text-primary'"
                        :aria-current="isCurrent(item.id) ? 'page' : undefined"
                        :data-testid="`clinic-dashboard-tab-${item.id}`"
                    >
                        {{ item.label }}
                    </NuxtLink>
                </li>
            </template>
        </ul>
    </nav>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useId, useRoute } from '#imports'
import { vCloseOnOutsideClick } from '@findadoc/web-base/composables/closeOnOutsideClick'
import { clinicDashboardTabGroups, type ClinicDashboardTab } from '~/utils/clinicDashboardTabs'

/**
 * The dashboard's tabs, in a Bookings group and a Clinic group. A phone with more tabs than fit on
 * one row gets a menu button instead. `current` is the open tab; `bookingOpen` marks no tab as the
 * page, since a booking's detail is open over it.
 */
const props = defineProps<{
    tabs: { id: ClinicDashboardTab, label: string }[]
    current: ClinicDashboardTab
    bookingOpen: boolean
    label: string
}>()

/** Up to this many tabs fit on one row on a phone. */
const PHONE_ROW_MAX = 3

const { t } = useI18n()
const route = useRoute()
const menuId = useId()
const isOpen = ref(false)
const menuButtonRef = ref<HTMLButtonElement | null>(null)

const groups = computed(() => clinicDashboardTabGroups(props.tabs))
const usesMenu = computed(() => props.tabs.length > PHONE_ROW_MAX)
const currentLabel = computed(() => props.tabs.find(item => item.id === props.current)?.label ?? '')
const currentGroupLabel = computed(() => {
    const group = groups.value.find(entry => entry.tabs.some(item => item.id === props.current))
    return group === undefined ? '' : t(`clinicDashboard.tabGroups.${group.id}`)
})

function isCurrent(id: ClinicDashboardTab): boolean {
    return props.current === id && !props.bookingOpen
}

function close(): void {
    isOpen.value = false
}

async function closeAndFocus(): Promise<void> {
    close()
    await nextTick()
    menuButtonRef.value?.focus()
}

watch(() => route.fullPath, close)
</script>
