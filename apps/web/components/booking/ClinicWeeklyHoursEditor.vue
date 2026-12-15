<template>
    <form
        class="card flex flex-col gap-5 p-5 shadow-card landscape:p-6"
        data-testid="clinic-weekly-hours"
        @submit.prevent="save"
    >
        <div class="flex flex-col gap-1">
            <h2 class="text-xl font-bold tracking-tight text-primary-text">
                {{ t('clinicDashboard.weeklyHours.heading') }}
            </h2>
            <p class="text-sm text-primary-text-muted">
                {{ t('clinicDashboard.weeklyHours.help') }}
            </p>
        </div>

        <BookingScheduleSelect
            :model-value="lane"
            :practitioners="practitioners"
            @update:model-value="selectLane"
        />
        <p
            v-if="lane !== null"
            class="-mt-2 text-sm text-primary-text-muted"
        >
            {{ t('clinicDashboard.weeklyHours.doctorHelp') }}
        </p>

        <p
            v-if="loadError"
            class="field-error"
            role="alert"
        >
            {{ t('clinicDashboard.loadError') }}
        </p>

        <WeeklyHoursFields
            v-else
            v-model:blocks="blocks"
            testid-prefix="clinic-weekly-hours"
            with-repeat
        />

        <p
            v-if="overlapping"
            class="field-error"
            role="alert"
        >
            {{ t('clinicDashboard.weeklyHours.invalid') }}
        </p>
        <p
            v-else-if="datesInvalid"
            class="field-error"
            role="alert"
        >
            {{ t('clinicDashboard.weeklyHours.datesInvalid') }}
        </p>

        <div class="flex items-center gap-3 border-t border-accent-bg pt-5">
            <button
                type="submit"
                class="btn btn-primary min-w-40"
                :disabled="saving || loadError || invalid"
                :aria-busy="saving"
                data-testid="clinic-weekly-hours-save"
            >
                <ButtonSpinner v-if="saving" />
                {{ saving ? t('clinicDashboard.saving') : t('clinicDashboard.weeklyHours.save') }}
            </button>
        </div>
    </form>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { BookingPractitioner, ClinicWeeklyHours } from '@findadoc/graphql'
import BookingScheduleSelect from '~/components/booking/BookingScheduleSelect.vue'
import ButtonSpinner from '@findadoc/web-base/components/common/ButtonSpinner.vue'
import { useAppToast } from '@findadoc/web-base/composables/useAppToast'
import WeeklyHoursFields from '~/components/booking/WeeklyHoursFields.vue'
import { jstDateKey } from '@findadoc/web-base/utils/booking/japanTime'
import {
    blockDatesInvalid,
    blocksOverlap,
    editableBlocks,
    scheduleHoursInput,
    upcomingAnchor,
    type EditableBlock
} from '~/utils/booking/weeklyHoursBlocks'
import { fetchClinicPractitioners, fetchClinicWeeklyHours, setClinicWeeklyHours } from '~/utils/booking/staffQuery'

/**
 * The usual week in Japan time, for the clinic or one doctor. Open starts
 * are these hours plus painted windows on the calendar, minus closures and held
 * appointments. A doctor with a week of their own is booked separately. Each block
 * repeats every week, every N weeks, or on the nth weekday of the month.
 */
const props = defineProps<{
    facilityId: string
}>()

const { t } = useI18n()
const toast = useAppToast()

const blocks = ref<EditableBlock[]>([])
const savedRows = ref<ClinicWeeklyHours[]>([])
const practitioners = ref<BookingPractitioner[]>([])
// null is the clinic's own week.
const lane = ref<string | null>(null)
const loadError = ref(false)
const saving = ref(false)

const overlapping = computed(() => blocksOverlap(blocks.value))
const datesInvalid = computed(() => blockDatesInvalid(blocks.value))
const invalid = computed(() => overlapping.value || datesInvalid.value)

function showLane(): void {
    const todayKey = jstDateKey(new Date())
    blocks.value = editableBlocks(savedRows.value.filter(row => (row.practitionerId ?? null) === lane.value))
    // A past anchor shows as the next day in the same rhythm, so the picker can select it.
    for (const block of blocks.value) {
        const { anchorDate, intervalWeeks } = block.repeat
        if (anchorDate !== null && intervalWeeks !== null) {
            block.repeat.anchorDate = upcomingAnchor(anchorDate, intervalWeeks, todayKey)
        }
    }
}

function selectLane(value: string | null): void {
    lane.value = value
    showLane()
}

async function load(): Promise<void> {
    const [loaded, doctors] = await Promise.all([
        fetchClinicWeeklyHours(props.facilityId),
        fetchClinicPractitioners(props.facilityId)
    ])
    loadError.value = loaded === null
    savedRows.value = loaded ?? []
    practitioners.value = doctors
    showLane()
}

async function save(): Promise<void> {
    if (invalid.value) {
        return
    }
    saving.value = true
    const savedLane = lane.value
    const saved = await setClinicWeeklyHours({
        facilityId: props.facilityId,
        practitionerId: savedLane,
        hours: scheduleHoursInput(blocks.value)
    })
    saving.value = false
    if (saved === null) {
        toast.error(t('clinicDashboard.saveFailed'))
        return
    }
    savedRows.value = [
        ...savedRows.value.filter(row => (row.practitionerId ?? null) !== savedLane),
        ...saved
    ]
    // A doctor's first saved week gives them their own schedule.
    practitioners.value = practitioners.value.map(practitioner => practitioner.id === savedLane
        ? { ...practitioner, hasOwnSchedule: saved.length > 0 || practitioner.hasOwnSchedule }
        : practitioner)
    if (lane.value === savedLane) {
        showLane()
    }
    toast.success(t('clinicDashboard.saved'))
}

onMounted(load)
</script>
