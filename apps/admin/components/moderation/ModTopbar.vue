<template>
    <div class="flex w-full flex-col gap-3">
        <div v-if="moderationScreenStore.listScreenIsActive()">
            <ModListTopbar />
        </div>
        <div
            v-if="moderationScreenStore.editSubmissionScreenIsActive()"
            class="w-full min-w-0"
        >
            <ModEditSubmissionTopbar
                data-test-id="mod-edit-submission-topbar"
            />
        </div>
        <div
            v-if="moderationScreenStore.editFacilityScreenIsActive()
                || moderationScreenStore.editHealthcareProfessionalScreenIsActive()"
            class="w-full min-w-0"
        >
            <ModEditFacilityOrProfessionalTopbar />
        </div>
        <div
            v-if="moderationScreenStore.createHealthcareProfessionalScreenIsActive()"
            class="w-full min-w-0"
        >
            <ModCreateFacilityOrProfessionalTopbar />
        </div>
        <div
            v-if="moderationScreenStore.createFacilityScreenIsActive()"
            class="w-full min-w-0"
        >
            <ModCreateFacilityOrProfessionalTopbar />
        </div>
        <div
            v-if="moderationScreenStore.clinicAccountScreenIsActive()"
            class="flex w-full min-w-0 items-center"
        >
            <NuxtLink
                :to="moderationListPath(MODERATION_SECTION.clinics)"
                class="btn btn-secondary btn-sm"
                data-testid="mod-clinic-account-back"
            >
                <span aria-hidden="true">‹</span>
                {{ t('clinicAccount.back') }}
            </NuxtLink>
        </div>
        <div
            v-if="moderationScreenStore.listingClaimScreenIsActive()"
            class="flex w-full min-w-0 items-center"
        >
            <NuxtLink
                :to="moderationListPath(MODERATION_SECTION.claims)"
                class="btn btn-secondary btn-sm"
                data-testid="mod-claim-back"
            >
                <span aria-hidden="true">‹</span>
                {{ t('verification.claim.back') }}
            </NuxtLink>
        </div>
    </div>
</template>

<script setup lang="ts">
import { useI18n } from '#imports'
import { useModerationScreenStore } from '~/stores/moderationScreenStore'
import { MODERATION_SECTION, moderationListPath } from '~/utils/moderationRoutes'

const { t } = useI18n()
const moderationScreenStore = useModerationScreenStore()
</script>
