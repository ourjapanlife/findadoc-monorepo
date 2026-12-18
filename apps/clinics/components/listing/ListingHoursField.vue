<template>
    <fieldset
        class="flex flex-col gap-3"
        data-testid="listing-hours"
    >
        <legend class="field-label">
            {{ t('listing.fields.hours') }}
        </legend>
        <p class="field-hint">
            {{ t('listing.fields.hoursHint') }}
        </p>
        <ul class="m-0 flex list-none flex-col divide-y divide-accent-bg rounded-lg border border-accent-bg p-0">
            <li
                v-for="day in OPENING_DAYS"
                :key="day"
                class="flex flex-col gap-3 p-3 landscape:flex-row landscape:items-start"
                :data-testid="`listing-hours-${day}`"
            >
                <label class="flex w-40 shrink-0 cursor-pointer items-center gap-3 pt-2">
                    <input
                        type="checkbox"
                        class="size-5 accent-primary"
                        :checked="blocksFor(day).length > 0"
                        :disabled="disabled"
                        :data-testid="`listing-hours-${day}-open`"
                        @change="toggleDay(day)"
                    >
                    <span class="font-semibold text-primary-text">{{ openingDayLabel(day, t) }}</span>
                </label>
                <p
                    v-if="blocksFor(day).length === 0"
                    class="m-0 pt-2 text-sm text-primary-text-muted"
                >
                    {{ hours.length > 0 ? t('openingHours.closed') : t('listing.fields.hoursUnknown') }}
                </p>
                <div
                    v-else
                    class="flex flex-1 flex-col gap-2"
                >
                    <div
                        v-for="(entry, position) in blocksFor(day)"
                        :key="entry.index"
                        class="flex flex-wrap items-center gap-2"
                    >
                        <select
                            class="field w-28"
                            :value="entry.block.opens"
                            :disabled="disabled"
                            :aria-label="t('listing.fields.opensOn', { day: openingDayLabel(day, t) })"
                            :data-testid="`listing-hours-${day}-opens-${position}`"
                            @change="setTime(entry.index, 'opens', $event)"
                        >
                            <option
                                v-for="time in openingTimeOptions(entry.block.opens)"
                                :key="time"
                                :value="time"
                            >
                                {{ time }}
                            </option>
                        </select>
                        <span
                            class="text-primary-text-muted"
                            aria-hidden="true"
                        >–</span>
                        <select
                            class="field w-28"
                            :value="entry.block.closes"
                            :disabled="disabled"
                            :aria-label="t('listing.fields.closesOn', { day: openingDayLabel(day, t) })"
                            :data-testid="`listing-hours-${day}-closes-${position}`"
                            @change="setTime(entry.index, 'closes', $event)"
                        >
                            <option
                                v-if="!entry.block.closes"
                                value=""
                                disabled
                            >
                                –
                            </option>
                            <option
                                v-for="time in closingTimeOptions(entry.block.opens, entry.block.closes)"
                                :key="time"
                                :value="time"
                            >
                                {{ time }}
                            </option>
                        </select>
                        <button
                            v-if="!disabled"
                            type="button"
                            class="btn btn-ghost btn-sm"
                            :aria-label="t('listing.fields.removeHours', { day: openingDayLabel(day, t) })"
                            @click="removeBlock(entry.index)"
                        >
                            {{ t('listing.fields.remove') }}
                        </button>
                    </div>
                    <div
                        v-if="!disabled"
                        class="flex flex-wrap gap-2"
                    >
                        <button
                            v-if="blocksFor(day).length < MAX_OPENING_BLOCKS_PER_DAY"
                            type="button"
                            class="btn btn-ghost btn-sm text-primary"
                            :data-testid="`listing-hours-${day}-add-break`"
                            @click="hours = addBreak(hours, day)"
                        >
                            {{ t('listing.fields.addBreak') }}
                        </button>
                        <button
                            v-if="checkedDaysOtherThan(hours, day).length > 0"
                            type="button"
                            class="btn btn-ghost btn-sm text-primary"
                            :data-testid="`listing-hours-${day}-copy`"
                            @click="hours = copyDayToCheckedDays(hours, day)"
                        >
                            {{ t('listing.fields.copyToChecked') }}
                        </button>
                    </div>
                </div>
            </li>
        </ul>
        <p
            v-if="problem"
            class="field-error"
            role="alert"
        >
            {{ t('listing.fields.hoursInvalid') }}
        </p>
    </fieldset>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { OpeningDay, OpeningHours } from '@findadoc/graphql'
import { MAX_OPENING_BLOCKS_PER_DAY, OPENING_DAYS, openingHoursProblem } from '@findadoc/utils'
import { openingDayLabel } from '@findadoc/web-base/utils/openingHours'
import {
    addBreak,
    blocksForDay,
    checkedDaysOtherThan,
    closeDay,
    closingTimeOptions,
    copyDayToCheckedDays,
    openDay,
    openingTimeOptions
} from '@findadoc/web-base/utils/openingHoursEditor'

/**
 * Opening hours in Japan time, a row per day. No blocks at all is unknown on the clinic page;
 * once any day has hours, a day without them is closed.
 */
defineProps<{ disabled?: boolean }>()
const { t } = useI18n()
const hours = defineModel<OpeningHours[]>({ required: true })

function blocksFor(day: OpeningDay) {
    return blocksForDay(hours.value, day)
}

function toggleDay(day: OpeningDay): void {
    hours.value = blocksFor(day).length > 0 ? closeDay(hours.value, day) : openDay(hours.value, day)
}

function removeBlock(index: number): void {
    hours.value = hours.value.filter((_block, position) => position !== index)
}

function setTime(index: number, field: 'opens' | 'closes', event: Event): void {
    if (event.target instanceof HTMLSelectElement) {
        const value = event.target.value
        hours.value = hours.value.map((block, position) => (position === index ? { ...block, [field]: value } : block))
    }
}

/** True when the hours cannot be saved: a bad time, a block that closes before it opens, or an overlap. */
const problem = computed(() => openingHoursProblem(hours.value) !== null)

defineExpose({ problem })
</script>
