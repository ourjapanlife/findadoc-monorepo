<template>
    <section
        class="flex flex-col gap-4 p-3 md:h-full md:min-h-0 md:overflow-y-auto md:p-4"
        data-testid="mod-change-requests"
    >
        <p class="m-0 max-w-2xl text-sm text-primary-text-muted">
            {{ t('verification.changes.help') }}
        </p>
        <ChikoLoader
            v-if="requests === undefined"
            size="sm"
            hide-label
        />
        <div
            v-else-if="requests === null"
            class="flex flex-col items-start gap-3"
        >
            <p
                class="field-error"
                role="alert"
                data-testid="mod-change-requests-error"
            >
                {{ t('verification.loadError') }}
            </p>
            <button
                type="button"
                class="btn btn-secondary btn-sm"
                @click="load"
            >
                {{ t('verification.retry') }}
            </button>
        </div>
        <p
            v-else-if="requests.length === 0"
            class="m-0 text-primary-text-muted"
            data-testid="mod-change-requests-empty"
        >
            {{ t('verification.changes.empty') }}
        </p>
        <ul
            v-else
            class="m-0 flex max-w-3xl list-none flex-col gap-4 p-0"
        >
            <li
                v-for="request in requests"
                :key="request.id"
            >
                <ModChangeRequestCard
                    :request="request"
                    :facility="request.facilityId ? facilities[request.facilityId] ?? null : null"
                    :professional="request.professionalId ? professionals[request.professionalId] ?? null : null"
                    @decided="removeDecided"
                />
            </li>
        </ul>
    </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from '#imports'
import type { Facility, HealthcareProfessional, ListingChangeRequest } from '@findadoc/graphql'
import ChikoLoader from '@findadoc/web-base/components/common/ChikoLoader.vue'
import ModChangeRequestCard from '~/components/moderation/ModChangeRequestCard.vue'
import {
    fetchFacilitiesById,
    fetchPendingChangeRequests,
    fetchProfessionalsById
} from '~/utils/listingVerificationApi'

/**
 * Owner and doctor changes that wait for a moderator, oldest first: a clinic's names, address, and
 * pin, and a doctor's names. Each one shows what is on record now next to what was asked for.
 */
const { t } = useI18n()
// undefined while loading, null when the API failed.
const requests = ref<ListingChangeRequest[] | null | undefined>(undefined)
const facilities = ref<Record<string, Facility>>({})
const professionals = ref<Record<string, HealthcareProfessional>>({})

let loads = 0

async function load(): Promise<void> {
    const current = ++loads
    requests.value = undefined
    const result = await fetchPendingChangeRequests()
    if (current !== loads) {
        return
    }
    if (!result.ok) {
        requests.value = null
        return
    }
    const [loadedFacilities, loadedProfessionals] = await Promise.all([
        fetchFacilitiesById(result.data.map(request => request.facilityId ?? '')),
        fetchProfessionalsById(result.data.map(request => request.professionalId ?? ''))
    ])
    if (current !== loads) {
        return
    }
    facilities.value = loadedFacilities
    professionals.value = loadedProfessionals
    requests.value = result.data
}

function removeDecided(requestId: string): void {
    requests.value = (requests.value ?? []).filter(request => request.id !== requestId)
}

onMounted(load)
</script>
