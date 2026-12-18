import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { BookingClinic } from '@findadoc/graphql'
import { fetchMyBookingClinics } from '~/utils/staffQuery'

/**
 * The clinics the signed-in account belongs to, for the clinic picker and the header's
 * Switch clinic link. Pages load it after the session gate has signed the user in.
 */
export const useMyBookingClinicsStore = defineStore('myBookingClinicsStore', () => {
    /** Null until loaded, and when the last load failed. */
    const clinics = ref<BookingClinic[] | null>(null)
    const isLoading = ref(false)

    const hasClinics = computed(() => (clinics.value?.length ?? 0) > 0)

    async function refresh(): Promise<BookingClinic[] | null> {
        isLoading.value = true
        try {
            clinics.value = await fetchMyBookingClinics()
        } finally {
            isLoading.value = false
        }
        return clinics.value
    }

    function reset(): void {
        clinics.value = null
        isLoading.value = false
    }

    return { clinics, isLoading, hasClinics, refresh, reset }
})
