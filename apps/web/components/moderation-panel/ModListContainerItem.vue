<template>
    <tr
        class="cursor-pointer border-b border-accent-bg"
        :class="selected ? 'bg-primary/10' : 'hover:bg-accent-bg/30'"
        @click="openRow"
    >
        <td
            v-if="selectable"
            class="w-10 px-3 py-2"
            @click.stop
        >
            <input
                v-if="rowSelectable"
                type="checkbox"
                :checked="selected"
                :aria-label="t('moderationTable.selectRow', { name: row.cells[row.linkColumn] ?? '' })"
                :data-testid="`mod-table-select-${row.id}`"
                @change="emit('toggle')"
            >
        </td>
        <td class="px-3 py-2 text-primary-text-muted tabular-nums">
            {{ rowNumber }}
        </td>
        <td
            v-for="column in columns"
            :key="column.id"
            class="px-3 py-2 align-top text-primary-text"
        >
            <template v-if="column.id === row.linkColumn">
                <NuxtLink
                    :to="row.href"
                    :data-testid="row.testId"
                    class="font-semibold text-primary-text hover:underline"
                    @click="emit('open')"
                >
                    {{ row.cells[column.id] }}
                </NuxtLink>
                <span
                    v-for="badge in row.cellBadges?.[column.id] ?? []"
                    :key="badge.label"
                    class="ml-2 inline-block rounded-full px-2 py-0.5 text-xs text-primary-inverted"
                    :class="badge.className"
                    :data-testid="badge.testId"
                >
                    {{ badge.label }}
                </span>
            </template>
            <div
                v-else-if="column.id === 'status'"
                class="flex flex-wrap gap-1"
            >
                <template
                    v-for="badge in row.badges"
                    :key="badge.label"
                >
                    <ModStatusPill
                        v-if="badge.pill"
                        :pill="badge.pill"
                    />
                    <span
                        v-else
                        class="rounded-full px-2 py-0.5 text-xs text-primary-inverted"
                        :class="badge.className"
                    >
                        {{ badge.label }}
                    </span>
                </template>
            </div>
            <template v-else>
                <span>{{ row.cells[column.id] }}</span>
                <span
                    v-for="badge in row.cellBadges?.[column.id] ?? []"
                    :key="badge.label"
                    class="ml-2 inline-block rounded-full px-2 py-0.5 text-xs text-primary-inverted"
                    :class="badge.className"
                    :data-testid="badge.testId"
                >
                    {{ badge.label }}
                </span>
            </template>
        </td>
    </tr>
</template>

<script setup lang="ts">
import type { ModerationTableColumn, ModerationTableRow } from '~/utils/moderationTable'

const props = defineProps<{
    row: ModerationTableRow
    columns: ModerationTableColumn[]
    rowNumber: number
    selectable: boolean
    /** The column stays for alignment; only the checkbox is left out. */
    rowSelectable: boolean
    selected: boolean
}>()

const emit = defineEmits<{
    toggle: []
    open: []
}>()

const { t } = useI18n()
const router = useRouter()

function openRow(event: MouseEvent) {
    const target = event.target
    if (target instanceof Element && target.closest('a, button, input, label')) {
        return
    }
    emit('open')
    router.push(props.row.href)
}
</script>
