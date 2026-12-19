<template>
    <div
        class="flex items-start gap-3 rounded-lg border border-accent-bg p-3 text-sm"
        :class="claim.contactVerified ? 'bg-primary/5' : 'bg-accent-bg/30'"
        data-testid="claim-contact-notice"
        :data-state="state"
    >
        <span
            class="mt-0.5 font-bold"
            :class="claim.contactVerified ? 'text-primary' : 'text-primary-text-muted'"
            aria-hidden="true"
        >{{ icon }}</span>
        <p class="m-0 text-primary-text">
            {{ message }}
        </p>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ListingClaim } from '@findadoc/graphql'
import { contactCheckState } from '~/utils/listingClaimSteps'

/**
 * The contact check, in words: done, a code to the email already on the listing, or, without
 * one, a moderator's call to the number on the listing.
 */
const props = defineProps<{
    claim: Pick<
        ListingClaim,
        | 'status'
        | 'contactVerified'
        | 'emailDomainMatched'
        | 'facilityEmail'
        | 'facilityPhone'
        | 'contactCodeEmailedAt'
        | 'contactCodeEmailsLeft'
    >
}>()
const { t } = useI18n()

const state = computed(() => contactCheckState(props.claim))

const icon = computed(() => {
    if (props.claim.contactVerified) {
        return '✓'
    }
    return state.value === 'canEmail' || state.value === 'emailed' ? '✉' : '☎'
})

const message = computed(() => {
    const email = props.claim.facilityEmail ?? ''
    switch (state.value) {
        case 'emailMatched':
            return t('listing.contact.emailMatched')
        case 'verified':
            return t('listing.contact.verified')
        case 'emailed':
            return t('listing.contact.emailed', { email })
        case 'canEmail':
            return t('listing.contact.willEmail', { email })
        case 'willCall':
            return t('listing.contact.willCall', { phone: props.claim.facilityPhone ?? '' })
        default:
            return t('listing.contact.willContact')
    }
})
</script>
