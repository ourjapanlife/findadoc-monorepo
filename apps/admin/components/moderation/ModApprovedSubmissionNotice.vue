<template>
    <div
        role="status"
        class="mb-4 flex flex-col gap-2 rounded-xl border border-primary/40 bg-primary/10 p-4 text-primary-text"
        data-testid="mod-approved-submission-notice"
    >
        <p class="font-bold">
            {{ t('modSubmissionForm.approvedReadOnly') }}
        </p>
        <p class="text-sm">
            {{ t('modSubmissionForm.approvedEditPublished') }}
        </p>
        <div
            v-if="facilityId || healthcareProfessionalId"
            class="flex flex-wrap gap-4"
        >
            <NuxtLink
                v-if="facilityId"
                :to="facilityPath(facilityId)"
                class="text-primary underline underline-offset-4"
                data-testid="mod-approved-submission-facility"
            >
                {{ t('modSubmissionForm.openApprovedFacility') }}
            </NuxtLink>
            <NuxtLink
                v-if="healthcareProfessionalId"
                :to="healthcareProfessionalPath(healthcareProfessionalId)"
                class="text-primary underline underline-offset-4"
                data-testid="mod-approved-submission-professional"
            >
                {{ t('modSubmissionForm.openApprovedProfessional') }}
            </NuxtLink>
        </div>
    </div>
</template>

<script setup lang="ts">
import { facilityPath, healthcareProfessionalPath } from '~/utils/moderationRoutes'
import type { Maybe } from '@findadoc/graphql'
import { useI18n } from '#imports'

/*
 * An approved submission is read-only: the API refuses any change to it. The moderator edits the
 * facility or professional approval published instead.
 */
defineProps<{
    facilityId?: Maybe<string>
    healthcareProfessionalId?: Maybe<string>
}>()

const { t } = useI18n()
</script>
