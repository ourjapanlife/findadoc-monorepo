<template>
    <!--
        Behind "More filters" so the main bar stays quiet (#336). Two groups: facts about the
        doctor narrow the doctors, facts about the clinic narrow the clinics. Each starts at Any.
    -->
    <div
        id="search-more-filters"
        data-testid="search-more-filters"
        class="card grid grid-cols-1 gap-x-8 gap-y-5 p-4 landscape:grid-cols-2 landscape:p-5"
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

        <div
            v-if="moreFilterCount"
            class="flex justify-end landscape:col-span-2"
        >
            <button
                type="button"
                data-testid="search-clear-more-filters"
                class="btn btn-ghost btn-sm"
                @click="emit('clear')"
            >
                {{ t('search.clearMoreFilters') }}
            </button>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { PAYMENT_TYPES } from '@findadoc/utils'
import FilterCheckChips from '~/components/search/FilterCheckChips.vue'
import FilterSegments from '~/components/search/FilterSegments.vue'
import { useSearchResultsStore } from '~/stores/searchResultsStore'
import { countMoreFilters } from '~/utils/searchDirectory'
import {
    genderOptions,
    insuranceOptions,
    paymentFilterOptions,
    professionalTypeOptions
} from '~/utils/searchMoreFilterLabels'
import { isDoctorGender, isInsuranceFilter, isProfessionalType } from '~/utils/searchMoreFilters'

const emit = defineEmits<{
    change: []
    clear: []
}>()

const { t } = useI18n()
const store = useSearchResultsStore()

// Bound straight to the store, like the main filters. '' is Any.
const professionalType = computed({
    get: () => store.selectedProfessionalType ?? '',
    set: value => {
        store.selectedProfessionalType = isProfessionalType(value) ? value : undefined
    }
})

const gender = computed({
    get: () => store.selectedGender ?? '',
    set: value => {
        store.selectedGender = isDoctorGender(value) ? value : undefined
    }
})

const insurance = computed({
    get: () => store.selectedInsurance ?? '',
    set: value => {
        store.selectedInsurance = isInsuranceFilter(value) ? value : undefined
    }
})

const payments = computed<string[]>({
    get: () => store.selectedPayments ?? [],
    set: values => {
        // In display order, so the URL and the chips read the same whatever was clicked first.
        const picked = PAYMENT_TYPES.filter(type => values.includes(type))
        store.selectedPayments = picked.length ? picked : undefined
    }
})

const moreFilterCount = computed(() => countMoreFilters(store.filters))
</script>
