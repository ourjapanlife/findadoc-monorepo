<template>
    <!--
        The more filters, under the main ones in the filter sheet. Two groups: facts about
        the doctor narrow the doctors, facts about the clinic narrow the clinics. Each starts at Any.
    -->
    <div
        id="search-more-filters"
        data-testid="search-more-filters"
        class="grid grid-cols-1 gap-x-8 gap-y-5 landscape:grid-cols-2"
    >
        <section
            class="flex min-w-0 flex-col gap-4"
            aria-labelledby="search-more-filters-doctor"
        >
            <h2
                id="search-more-filters-doctor"
                class="m-0 text-xs font-semibold tracking-wide text-primary-text-muted uppercase"
            >
                {{ t('search.moreFiltersDoctor') }}
            </h2>
            <FilterSegments
                v-model="professionalType"
                :legend="t('search.typeLabel')"
                :options="professionalTypeOptions(t)"
                test-id="search-filter-type"
                @update:model-value="emit('change')"
            />
            <FilterSegments
                v-model="gender"
                :legend="t('search.genderLabel')"
                :options="genderOptions(t)"
                :hint="t('search.genderHint')"
                test-id="search-filter-gender"
                @update:model-value="emit('change')"
            />
        </section>

        <section
            class="flex min-w-0 flex-col gap-4 border-t border-accent-bg pt-5 landscape:border-t-0 landscape:border-l
                landscape:pt-0 landscape:pl-8"
            aria-labelledby="search-more-filters-clinic"
        >
            <h2
                id="search-more-filters-clinic"
                class="m-0 text-xs font-semibold tracking-wide text-primary-text-muted uppercase"
            >
                {{ t('search.moreFiltersClinic') }}
            </h2>
            <FilterSegments
                v-model="openTime"
                :legend="t('search.openTimeLabel')"
                :options="openTimeChoices"
                :hint="openTime === OPEN_TIME.ALL ? undefined : t('search.openTimeHint')"
                test-id="search-filter-open"
                @update:model-value="emit('change')"
            />
            <FilterSegments
                v-model="insurance"
                :legend="t('search.insuranceLabel')"
                :options="insuranceOptions(t)"
                test-id="search-filter-insurance"
                @update:model-value="emit('change')"
            />
            <FilterCheckChips
                v-model="payments"
                :legend="t('search.payment')"
                :options="paymentFilterOptions(t)"
                :hint="t('search.paymentHint')"
                test-id="search-filter-payment"
                @update:model-value="emit('change')"
            />
            <p class="m-0 text-sm text-primary-text-muted">
                {{ t('search.clinicFiltersHint') }}
            </p>
        </section>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { PAYMENT_TYPES } from '@findadoc/utils'
import FilterCheckChips from '~/components/search/FilterCheckChips.vue'
import FilterSegments from '~/components/search/FilterSegments.vue'
import { useSearchResultsStore } from '~/stores/searchResultsStore'
import { useSearchDirectory } from '~/composables/useSearchDirectory'
import {
    genderOptions,
    insuranceOptions,
    openTimeOptions,
    paymentFilterOptions,
    professionalTypeOptions
} from '~/utils/searchMoreFilterLabels'
import { isDoctorGender, isInsuranceFilter, isProfessionalType } from '@findadoc/web-base/utils/searchMoreFilters'
import { DEFAULT_OPEN_TIME, isOpenTime, OPEN_TIME, type OpenTime } from '@findadoc/web-base/utils/searchOpenTime'
import {
    paymentFilterClickedProps,
    segmentFilterClickedProps,
    trackFilterClicked
} from '~/utils/analyticsEvents'

const emit = defineEmits<{
    change: []
}>()

const { t } = useI18n()
const store = useSearchResultsStore()

/*
 * Bound straight to the store, like the main filters. '' is Any. Each click reports the fixed
 * filter word only, after the type guard, so nothing the visitor typed can reach Umami.
 */
const professionalType = computed({
    get: () => store.selectedProfessionalType ?? '',
    set: value => {
        const before = store.selectedProfessionalType
        store.selectedProfessionalType = isProfessionalType(value) ? value : undefined
        trackFilterClicked(segmentFilterClickedProps('type', before, store.selectedProfessionalType, 'filter_sheet'))
    }
})

const gender = computed({
    get: () => store.selectedGender ?? '',
    set: value => {
        const before = store.selectedGender
        store.selectedGender = isDoctorGender(value) ? value : undefined
        trackFilterClicked(segmentFilterClickedProps('gender', before, store.selectedGender, 'filter_sheet'))
    }
})

const insurance = computed({
    get: () => store.selectedInsurance ?? '',
    set: value => {
        const before = store.selectedInsurance
        store.selectedInsurance = isInsuranceFilter(value) ? value : undefined
        trackFilterClicked(segmentFilterClickedProps('insurance', before, store.selectedInsurance, 'filter_sheet'))
    }
})

const { availableOpenTimes } = useSearchDirectory()

/* A pill no clinic here is open for is left out, unless it is the one picked. */
const openTimeChoices = computed(() => openTimeOptions(t)
    .filter(option => availableOpenTimes.value.has(option.value as OpenTime) || option.value === store.selectedOpenTime))

/* A sort, not a filter: no click event, and every clinic stays in the list. */
const openTime = computed({
    get: () => store.selectedOpenTime,
    set: value => {
        store.selectedOpenTime = isOpenTime(value) ? value : DEFAULT_OPEN_TIME
    }
})

const payments = computed<string[]>({
    get: () => store.selectedPayments ?? [],
    set: values => {
        // In display order, so the URL and the chips read the same whatever was clicked first.
        const before = store.selectedPayments ?? []
        const picked = PAYMENT_TYPES.filter(type => values.includes(type))
        store.selectedPayments = picked.length ? picked : undefined
        trackFilterClicked(paymentFilterClickedProps(before, picked, 'filter_sheet'))
    }
})
</script>
