<template>
    <form
        class="card flex flex-col gap-6 p-5 shadow-card landscape:p-6"
        data-testid="clinic-export-panel"
        @submit.prevent="download"
    >
        <header class="flex flex-col gap-1">
            <h2 class="text-xl font-bold tracking-tight text-primary-text">
                {{ t('clinicDashboard.export.heading') }}
            </h2>
            <p class="text-sm text-primary-text-muted">
                {{ t('clinicDashboard.export.intro') }}
            </p>
        </header>

        <fieldset class="flex flex-col gap-2">
            <legend class="field-label">
                {{ t('clinicDashboard.export.format') }}
            </legend>
            <div class="flex flex-wrap gap-x-6 gap-y-2">
                <label
                    v-for="option in formatOptions"
                    :key="option.value"
                    class="inline-flex cursor-pointer items-center gap-2 text-sm"
                >
                    <input
                        v-model="format"
                        type="radio"
                        class="size-4 accent-primary"
                        name="clinic-export-format"
                        :value="option.value"
                        :data-testid="`clinic-export-format-${option.value.toLowerCase()}`"
                    >
                    {{ option.label }}
                </label>
            </div>
        </fieldset>

        <fieldset class="flex flex-col gap-2">
            <legend class="field-label">
                {{ t('clinicDashboard.export.period') }}
            </legend>
            <div class="flex flex-wrap gap-x-6 gap-y-2">
                <label class="inline-flex cursor-pointer items-center gap-2 text-sm">
                    <input
                        v-model="allTime"
                        type="radio"
                        class="size-4 accent-primary"
                        name="clinic-export-period"
                        :value="false"
                        data-testid="clinic-export-period-range"
                    >
                    {{ t('clinicDashboard.export.periods.range') }}
                </label>
                <label class="inline-flex cursor-pointer items-center gap-2 text-sm">
                    <input
                        v-model="allTime"
                        type="radio"
                        class="size-4 accent-primary"
                        name="clinic-export-period"
                        :value="true"
                        data-testid="clinic-export-period-all"
                    >
                    {{ t('clinicDashboard.export.periods.all') }}
                </label>
            </div>
            <div
                v-if="!allTime"
                class="flex flex-wrap gap-4"
            >
                <label class="flex flex-col gap-1 text-sm text-primary-text-muted">
                    {{ t('clinicDashboard.export.from') }}
                    <input
                        v-model="from"
                        type="date"
                        class="field w-44"
                        required
                        :max="to || undefined"
                        data-testid="clinic-export-from"
                    >
                </label>
                <label class="flex flex-col gap-1 text-sm text-primary-text-muted">
                    {{ t('clinicDashboard.export.to') }}
                    <input
                        v-model="to"
                        type="date"
                        class="field w-44"
                        required
                        :min="from || undefined"
                        data-testid="clinic-export-to"
                    >
                </label>
            </div>
            <p class="text-sm text-primary-text-muted">
                {{ t('clinicDashboard.export.periodHelp') }}
            </p>
        </fieldset>

        <p
            v-if="loadError"
            class="field-error"
            role="alert"
        >
            {{ t('clinicDashboard.loadError') }}
        </p>
        <fieldset
            v-for="group in groups"
            :key="group.id"
            class="flex flex-col gap-2"
            :data-testid="`clinic-export-group-${group.id.toLowerCase()}`"
        >
            <legend class="field-label">
                {{ t(`clinicDashboard.export.groups.${group.id.toLowerCase()}`) }}
            </legend>
            <p
                v-if="group.id === BookingExportColumnGroup.Medical"
                class="text-sm text-primary-text-muted"
            >
                {{ t('clinicDashboard.export.medicalWarning') }}
            </p>
            <div class="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
                <label
                    v-for="column in group.columns"
                    :key="column.id"
                    class="inline-flex cursor-pointer items-center gap-2 text-sm"
                >
                    <input
                        v-model="chosen"
                        type="checkbox"
                        class="size-4 accent-primary"
                        :value="column.id"
                        :data-testid="`clinic-export-column-${column.id}`"
                    >
                    {{ te(column.labelKey) ? t(column.labelKey) : column.id }}
                </label>
            </div>
        </fieldset>

        <div class="flex flex-wrap items-center gap-3">
            <button
                type="submit"
                class="btn btn-primary"
                :disabled="!canDownload"
                :aria-busy="exporting"
                data-testid="clinic-export-download"
            >
                <ButtonSpinner v-if="exporting" />
                {{ exporting ? t('clinicDashboard.export.working') : t('clinicDashboard.export.button') }}
            </button>
            <p
                v-if="hint"
                class="text-sm text-primary-text-muted"
                data-testid="clinic-export-hint"
            >
                {{ hint }}
            </p>
        </div>
        <p
            v-if="message"
            class="text-sm"
            :class="failed ? 'field-error' : 'text-primary-text-muted'"
            :role="failed ? 'alert' : 'status'"
            data-testid="clinic-export-message"
        >
            {{ message }}
        </p>
    </form>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { BookingExportColumnGroup, BookingExportFormat, type BookingExportColumn } from '@findadoc/graphql'
import ButtonSpinner from '@findadoc/web-base/components/common/ButtonSpinner.vue'
import { ErrorCode } from '@findadoc/web-base/typedefs/serverResponse'
import {
    EXPORT_COLUMN_GROUPS,
    defaultExportColumnIds,
    defaultExportPeriod,
    downloadExportFile,
    exportLabels,
    exportNameLocale,
    isExportPeriodValid,
    orderedExportColumnIds
} from '~/utils/booking/bookingExport'
import { fetchBookingExportColumns, fetchBookingExportFile } from '~/utils/booking/staffQuery'

/**
 * The Export tab (#207): a clinic member downloads their clinic's booking requests as a CSV or
 * Excel file. The API builds the file and logs who asked; the browser only saves it.
 */
const props = defineProps<{
    facilityId: string
}>()

const { t, te, locale } = useI18n()

const columns = ref<BookingExportColumn[]>([])
const chosen = ref<string[]>([])
const loadError = ref(false)
const format = ref<BookingExportFormat>(BookingExportFormat.Csv)
const allTime = ref(false)
const period = defaultExportPeriod()
const from = ref(period.from)
const to = ref(period.to)
const exporting = ref(false)
const message = ref('')
const failed = ref(false)

const formatOptions = computed(() => [
    { value: BookingExportFormat.Csv, label: t('clinicDashboard.export.formats.csv') },
    { value: BookingExportFormat.Xlsx, label: t('clinicDashboard.export.formats.xlsx') }
])

const groups = computed(() => EXPORT_COLUMN_GROUPS
    .map(id => ({ id, columns: columns.value.filter(column => column.group === id) }))
    .filter(group => group.columns.length > 0))

const periodValid = computed(() => allTime.value || isExportPeriodValid(from.value, to.value))
const canDownload = computed(() =>
    !exporting.value && columns.value.length > 0 && chosen.value.length > 0 && periodValid.value)

const hint = computed(() => {
    if (columns.value.length > 0 && chosen.value.length === 0) {
        return t('clinicDashboard.export.noColumns')
    }
    return periodValid.value ? '' : t('clinicDashboard.export.periodInvalid')
})

async function load(): Promise<void> {
    loadError.value = false
    const loaded = await fetchBookingExportColumns(props.facilityId)
    if (loaded === null) {
        loadError.value = true
        columns.value = []
        return
    }
    columns.value = loaded
    chosen.value = defaultExportColumnIds(loaded)
}

function failureMessage(errorCode: ErrorCode | null): string {
    return errorCode === ErrorCode.EXPORT_TOO_LARGE
        ? t('clinicDashboard.export.tooLarge')
        : t('clinicDashboard.export.failed')
}

async function download(): Promise<void> {
    if (!canDownload.value) {
        return
    }
    exporting.value = true
    message.value = ''
    failed.value = false
    const columnIds = orderedExportColumnIds(columns.value, new Set(chosen.value))
    const result = await fetchBookingExportFile({
        facilityId: props.facilityId,
        format: format.value,
        from: allTime.value ? null : from.value,
        to: allTime.value ? null : to.value,
        columns: columnIds,
        labels: exportLabels(columns.value, columnIds, t, te),
        nameLocale: exportNameLocale(locale.value)
    })
    exporting.value = false
    if ('errorCode' in result) {
        failed.value = true
        message.value = failureMessage(result.errorCode)
        return
    }
    const { file } = result
    downloadExportFile(file.contentBase64, file.fileName, file.contentType)
    message.value = file.truncated
        ? t('clinicDashboard.export.truncated', { n: file.rowCount })
        : t('clinicDashboard.export.done', { n: file.rowCount }, file.rowCount)
}

watch(() => props.facilityId, () => {
    void load()
})
onMounted(load)
</script>
