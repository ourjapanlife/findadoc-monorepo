<template>
    <div class="relative flex w-full flex-col md:h-full md:min-h-0">
        <div class="shrink-0 px-3 pt-3 pb-2">
            <div class="relative w-full sm:max-w-sm">
                <input
                    :value="search"
                    type="search"
                    :maxlength="MODERATION_SEARCH_MAX"
                    :placeholder="t('modDashboardTopbar.placeholderText')"
                    :aria-label="t('modDashboardTopbar.placeholderText')"
                    class="w-full rounded-lg border border-accent-bg bg-secondary-bg py-2.5 pr-3
                    pl-10 font-sans text-sm font-normal text-primary-text
                    placeholder-primary-text-muted"
                    data-testid="mod-submission-search-input"
                    @input="onSearchInput"
                >
                <SVGLookingGlass
                    role="img"
                    title="searching icon"
                    class="absolute top-3 left-3 size-4 text-primary-text-muted"
                />
            </div>
        </div>

        <div
            class="relative z-10 overflow-x-auto md:min-h-0 md:flex-1 md:overflow-auto"
            :aria-busy="loading"
        >
            <p
                v-if="loading"
                class="sr-only"
                role="status"
            >
                {{ t('moderationTable.loading') }}
            </p>
            <!-- A page change keeps the old rows under Chiko instead of blanking the table. -->
            <div
                v-if="loading && rows.length > 0"
                class="absolute inset-0 z-20 flex items-start justify-center bg-primary-bg/60 pt-16"
                data-testid="mod-table-loading-overlay"
            >
                <ChikoLoader />
            </div>
            <table class="w-full border-collapse text-sm">
                <thead class="sticky top-0 z-10 bg-secondary-bg">
                    <tr class="border-b border-accent-bg text-left">
                        <th
                            v-if="selectable"
                            class="w-10 px-3 py-2"
                        >
                            <input
                                ref="pageCheckbox"
                                type="checkbox"
                                :checked="pageSelection === 'all'"
                                :aria-label="t('moderationTable.selectPage')"
                                data-testid="mod-table-select-page"
                                @change="emit('toggle-page')"
                            >
                        </th>
                        <th class="w-12 px-3 py-2 font-medium text-primary-text-muted">
                            #
                        </th>
                        <th
                            v-for="column in visibleColumns"
                            :key="column.id"
                            draggable="true"
                            class="px-3 py-2 font-medium text-primary-text"
                            @dragstart="onDragStart(column.id, $event)"
                            @dragover.prevent
                            @drop="onDrop(column.id)"
                        >
                            <span class="inline-flex items-center gap-2">
                                <span
                                    class="cursor-grab text-primary-text-muted"
                                    aria-hidden="true"
                                    :title="t('moderationTable.dragColumn', { column: column.label })"
                                >⋮⋮</span>
                                <button
                                    v-if="column.sortField"
                                    type="button"
                                    class="inline-flex items-center gap-1 hover:text-primary"
                                    :aria-label="t('moderationTable.sortBy', { column: column.label })"
                                    @click="emit('sort', column.sortField)"
                                >
                                    {{ column.label }}
                                    <span v-if="sort?.field === column.sortField">
                                        {{ sort.direction === 'asc' ? '↑' : '↓' }}
                                    </span>
                                </button>
                                <span v-else>{{ column.label }}</span>
                            </span>
                        </th>
                    </tr>
                </thead>
                <tbody>
                    <template v-if="loading && rows.length === 0">
                        <!-- Skeleton rows in the table's shape, so the page does not jump when rows land. -->
                        <tr
                            v-for="skeleton in skeletonRowCount"
                            :key="`skeleton-${skeleton}`"
                            class="border-b border-accent-bg"
                            aria-hidden="true"
                            :data-testid="skeleton === 1 ? 'mod-table-loading' : undefined"
                        >
                            <td
                                v-for="cell in columnSpan"
                                :key="cell"
                                class="p-3"
                            >
                                <span class="block h-3 w-3/4 rounded-sm bg-accent-bg motion-safe:animate-pulse" />
                            </td>
                        </tr>
                    </template>
                    <tr
                        v-else-if="error !== ''"
                        data-testid="mod-table-error"
                    >
                        <td
                            :colspan="columnSpan"
                            class="px-4 py-16 text-center"
                        >
                            <p
                                role="alert"
                                class="mb-4 text-primary-text"
                            >
                                {{ error }}
                            </p>
                            <button
                                type="button"
                                class="rounded-lg border border-primary bg-secondary-bg px-4 py-2 text-sm font-semibold
                                text-primary hover:bg-primary/10"
                                data-testid="mod-table-retry"
                                @click="emit('retry')"
                            >
                                {{ t('moderationTable.retry') }}
                            </button>
                        </td>
                    </tr>
                    <tr
                        v-else-if="rows.length === 0"
                        data-testid="mod-table-empty"
                    >
                        <td
                            :colspan="columnSpan"
                            class="px-4 py-16 text-center text-primary-text-muted"
                        >
                            <img
                                :src="emptyStateIllustration"
                                alt=""
                                width="1536"
                                height="1024"
                                loading="lazy"
                                decoding="async"
                                class="mx-auto mb-4 h-32 w-auto object-contain"
                            >
                            <template v-if="searchText !== ''">
                                <p data-testid="mod-table-no-results">
                                    {{ t('moderationTable.noResults', { q: searchText }) }}
                                </p>
                                <button
                                    type="button"
                                    class="mt-4 rounded-lg border border-accent-bg bg-secondary-bg px-4 py-2 text-sm
                                    font-semibold text-primary-text hover:bg-accent-bg/30"
                                    data-testid="mod-table-clear-search"
                                    @click="emit('clear-search')"
                                >
                                    {{ t('moderationTable.clearSearch') }}
                                </button>
                            </template>
                            <p v-else>
                                {{ emptyLabel }}
                            </p>
                        </td>
                    </tr>
                    <template v-else>
                        <ModListContainerItem
                            v-for="(row, index) in rows"
                            :key="row.id"
                            :row="row"
                            :columns="visibleColumns"
                            :row-number="offset + index + 1"
                            :selectable="selectable"
                            :row-selectable="row.selectable !== false"
                            :selected="selectedIds.includes(row.id)"
                            @toggle="emit('toggle-row', row)"
                            @open="emit('open', row)"
                        />
                    </template>
                </tbody>
            </table>
        </div>

        <div class="relative z-10 shrink-0 border-t border-accent-bg bg-secondary-bg">
            <div
                v-if="selectable && (selectedNames.length > 0 || results.length > 0)"
                class="flex flex-col gap-2 border-b border-accent-bg px-3 py-2"
                data-testid="mod-table-bulk-footer"
            >
                <p
                    v-if="selectedNames.length > 0"
                    class="text-sm text-primary-text"
                >
                    {{ t('moderationTable.selectedRows', { count: selectedNames.length, names: selectedNames.join(', ') }) }}
                </p>
                <div class="flex flex-wrap gap-2">
                    <button
                        type="button"
                        class="inline-flex items-center gap-2 rounded-lg border border-error bg-secondary-bg px-3 py-1.5
                        text-sm font-semibold text-error hover:bg-error/10 disabled:opacity-40"
                        data-testid="mod-bulk-reject"
                        :disabled="pending || selectedNames.length === 0"
                        :aria-busy="pending"
                        @click="emit('reject')"
                    >
                        <ButtonSpinner v-if="pending" />
                        {{ t('moderationTable.rejectSelected') }}
                    </button>
                </div>
                <p
                    v-if="pending"
                    class="text-sm text-primary-text-muted"
                >
                    {{ t('moderationTable.working') }}
                </p>
                <ul
                    v-if="results.length > 0"
                    class="text-sm text-primary-text"
                >
                    <li
                        v-for="result in results"
                        :key="result.id"
                    >
                        {{ result.text }}
                    </li>
                </ul>
            </div>
            <div class="flex flex-col gap-2 px-3 py-2 md:flex-row md:items-center">
                <div class="flex w-full justify-center md:flex-1">
                    <Pagination
                        :current-offset="offset"
                        :total-items="totalItems"
                        :items-per-page="pageSize"
                        @update:offset="emit('update:offset', $event)"
                    />
                </div>
                <div class="flex w-full items-center justify-center gap-2 md:w-auto md:justify-end">
                    <label
                        for="items-per-page-select"
                        class="text-xs text-primary-text-muted sm:text-sm"
                    >{{ t('modListContainer.resultsPerPage') }}</label>
                    <select
                        id="items-per-page-select"
                        :value="pageSize"
                        class="rounded-sm border border-accent-bg bg-secondary-bg px-2 py-1 text-sm
                        text-primary-text focus:border-primary focus:ring-primary"
                        @change="onPageSizeChange"
                    >
                        <option
                            v-for="size in MODERATION_PAGE_SIZES"
                            :key="size"
                            :value="size"
                        >
                            {{ size }}
                        </option>
                    </select>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import ButtonSpinner from '@findadoc/web-base/components/common/ButtonSpinner.vue'
import { computed, ref, watch, watchEffect } from 'vue'
import ChikoLoader from '@findadoc/web-base/components/common/ChikoLoader.vue'
import SVGLookingGlass from '~/assets/icons/looking-glass.svg'
import type { ListOrder, ModerationTableColumn, ModerationTableRow, PageSelection } from '~/utils/moderationTable'
import { MODERATION_PAGE_SIZES, readColumnOrder, reorderColumns, writeColumnOrder } from '~/utils/moderationTable'
import { MODERATION_SEARCH_MAX } from '~/utils/moderationListQuery'

const emptyStateIllustration = '/illustrations/characters-together-welcomescreen.svg'

const props = defineProps<{
    columnStorageKey: string
    columns: ModerationTableColumn[]
    rows: ModerationTableRow[]
    emptyLabel: string
    loading: boolean
    /** The translated load error, or '' when the last load worked. */
    error: string
    search: string
    offset: number
    totalItems: number
    pageSize: number
    sort: ListOrder | null
    selectable: boolean
    selectedIds: string[]
    selectedNames: string[]
    pageSelection: PageSelection
    pending: boolean
    results: { id: string, text: string }[]
}>()

const emit = defineEmits<{
    'update:search': [value: string]
    'update:offset': [value: number]
    'update:pageSize': [value: number]
    sort: [field: string]
    'toggle-row': [row: ModerationTableRow]
    'toggle-page': []
    open: [row: ModerationTableRow]
    reject: []
    retry: []
    'clear-search': []
}>()

const { t } = useI18n()
const orderedIds = ref<string[]>([])
const pageCheckbox = ref<HTMLInputElement | null>(null)
let draggedColumnId = ''

const visibleColumns = computed(() => orderedIds.value.flatMap(id => {
    const column = props.columns.find(candidate => candidate.id === id)
    return column === undefined ? [] : [column]
}))

const columnSpan = computed(() => visibleColumns.value.length + 1 + (props.selectable ? 1 : 0))

/** As many skeleton rows as a page usually shows, without filling a 100-row page. */
const SKELETON_ROWS_MAX = 10
const skeletonRowCount = computed(() => Math.max(1, Math.min(props.pageSize, SKELETON_ROWS_MAX)))

const searchText = computed(() => props.search.trim())

watch(() => `${props.columnStorageKey}:${props.columns.map(column => column.id).join('|')}`, () => {
    orderedIds.value = readColumnOrder(props.columnStorageKey, props.columns.map(column => column.id))
}, { immediate: true })

watchEffect(() => {
    if (pageCheckbox.value) {
        pageCheckbox.value.indeterminate = props.pageSelection === 'some'
    }
})

function onSearchInput(event: Event) {
    emit('update:search', (event.target as HTMLInputElement).value)
}

function onPageSizeChange(event: Event) {
    emit('update:pageSize', Number((event.target as HTMLSelectElement).value))
}

function onDragStart(columnId: string, event: DragEvent) {
    draggedColumnId = columnId
    event.dataTransfer?.setData('text/plain', columnId)
}

function onDrop(targetId: string) {
    if (draggedColumnId === '') {
        return
    }
    orderedIds.value = reorderColumns(orderedIds.value, draggedColumnId, targetId)
    writeColumnOrder(props.columnStorageKey, orderedIds.value)
    draggedColumnId = ''
}
</script>
