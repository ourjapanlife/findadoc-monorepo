<template>
    <div
        class="flex items-start gap-3 rounded-lg border border-accent-bg p-3 text-sm"
        :class="claim.contactVerified ? 'bg-primary/5' : 'bg-accent-bg/30'"
        data-testid="claim-contact-notice"
    >
        <span
            class="mt-0.5 font-bold"
            :class="claim.contactVerified ? 'text-primary' : 'text-primary-text-muted'"
            aria-hidden="true"
        >{{ claim.contactVerified ? '✓' : '☎' }}</span>
        <p class="m-0 text-primary-text">
            {{ message }}
        </p>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ListingClaim } from '@findadoc/graphql'

/**
 * The contact check, in words: done by the sign-in email's domain, done by phone, or the call
 * still to come, to the number already on the listing.
 */
const props = defineProps<{
    claim: Pick<ListingClaim, 'contactVerified' | 'emailDomainMatched' | 'facilityPhone'>
}>()
const { t } = useI18n()

const message = computed(() => {
    if (props.claim.emailDomainMatched) {
        return t('listing.contact.emailMatched')
    }
    if (props.claim.contactVerified) {
        return t('listing.contact.phoneVerified')
    }
    return props.claim.facilityPhone
        ? t('listing.contact.willCall', { phone: props.claim.facilityPhone })
        : t('listing.contact.willContact')
})
</script>
