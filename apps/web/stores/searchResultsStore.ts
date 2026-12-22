import { defineStore } from 'pinia'
import { computed, ref, watch, type Ref } from 'vue'
import type { SearchFilters } from '@findadoc/web-base/utils/searchDirectory'
import type { JapanRegion } from '@findadoc/web-base/utils/japanRegions'
import type { SearchSort } from '@findadoc/web-base/utils/nearMe'
import { DEFAULT_OPEN_TIME, type OpenTime } from '@findadoc/web-base/utils/searchOpenTime'
import type { DoctorGender, InsuranceFilter, ProfessionalType } from '@findadoc/web-base/utils/searchMoreFilters'
import type { CareService, Locale, PaymentType, Specialty, SpecialtyCategory } from '@findadoc/graphql'

/** Results shown per "load more" step. */
export const SEARCH_RESULTS_PER_PAGE = 25

/**
 * The search screen's UI state: filters, how many results are shown, and the open facility.
 * The directory itself is server data and lives in vue-query (`useSearchDirectory`).
 */
export const useSearchResultsStore = defineStore('searchResultsStore', () => {
    const selectedCity: Ref<string | undefined> = ref()
    const selectedPrefecture: Ref<string | undefined> = ref()
    const selectedRegion: Ref<JapanRegion | undefined> = ref()
    const selectedSpecialtyGroup: Ref<SpecialtyCategory | undefined> = ref()
    const selectedSpecialties: Ref<Specialty[] | undefined> = ref()
    // A service under the care area, picked instead of a specialty.
    const selectedCareServices: Ref<CareService[] | undefined> = ref()
    const selectedLanguages: Ref<Locale[] | undefined> = ref()
    // "More filters". Undefined is "Any".
    const selectedProfessionalType: Ref<ProfessionalType | undefined> = ref()
    const selectedGender: Ref<DoctorGender | undefined> = ref()
    const selectedInsurance: Ref<InsuranceFilter | undefined> = ref()
    const selectedPayments: Ref<PaymentType[] | undefined> = ref()

    const filters = computed<SearchFilters>(() => ({
        city: selectedCity.value,
        prefecture: selectedPrefecture.value,
        region: selectedRegion.value,
        specialtyGroup: selectedSpecialtyGroup.value,
        specialties: selectedSpecialties.value,
        careServices: selectedCareServices.value,
        languages: selectedLanguages.value,
        professionalType: selectedProfessionalType.value,
        gender: selectedGender.value,
        insurance: selectedInsurance.value,
        payments: selectedPayments.value
    }))

    /*
     * How results are ordered, apart from the filters: it narrows nothing, so "Clear filters"
     * leaves it alone. Undefined is directory order.
     */
    const sort: Ref<SearchSort | undefined> = ref()

    /*
     * The "Open" pills in More filters. They order the clinics and hide none: open clinics first,
     * closed ones dimmed at the end. Open now is the default.
     */
    const selectedOpenTime: Ref<OpenTime> = ref(DEFAULT_OPEN_TIME)

    const currentPage = ref(1)

    /*
     * A new filter combination or order starts from the first page. Sync, so the reset lands
     * before search.vue restores `page` from a link; a queued reset would undo `?page=2`.
     */
    watch([filters, sort, selectedOpenTime], () => {
        currentPage.value = 1
    }, { flush: 'sync' })

    const activeFacilityId: Ref<string | undefined> = ref()

    function setActiveFacility(facilityId: string) {
        activeFacilityId.value = facilityId
    }

    function clearActiveSearchResult() {
        activeFacilityId.value = undefined
    }

    function clearFilters() {
        selectedCity.value = undefined
        selectedPrefecture.value = undefined
        selectedRegion.value = undefined
        selectedSpecialtyGroup.value = undefined
        selectedSpecialties.value = undefined
        selectedCareServices.value = undefined
        selectedLanguages.value = undefined
        clearMoreFilters()
    }

    /** Back to "Any" for type, gender, insurance, and payment. The main filters stay. */
    function clearMoreFilters() {
        selectedProfessionalType.value = undefined
        selectedGender.value = undefined
        selectedInsurance.value = undefined
        selectedPayments.value = undefined
        selectedOpenTime.value = DEFAULT_OPEN_TIME
    }

    return {
        selectedCity,
        selectedPrefecture,
        selectedRegion,
        selectedSpecialtyGroup,
        selectedSpecialties,
        selectedCareServices,
        selectedLanguages,
        selectedProfessionalType,
        selectedGender,
        selectedInsurance,
        selectedPayments,
        filters,
        clearFilters,
        clearMoreFilters,
        sort,
        selectedOpenTime,
        currentPage,
        activeFacilityId,
        setActiveFacility,
        clearActiveSearchResult
    }
})
