<template>
    <section
        class="card flex max-w-3xl flex-col gap-5 p-5 shadow-card"
        aria-labelledby="clinic-members-heading"
        data-testid="mod-clinic-members"
    >
        <div class="flex flex-col gap-1">
            <h3
                id="clinic-members-heading"
                class="text-lg font-bold text-primary-text"
            >
                {{ t('clinicAccount.membersHeading') }}
            </h3>
            <p class="text-sm text-primary-text-muted">
                {{ t('clinicAccount.membersHelp') }}
            </p>
        </div>
        <p
            v-if="props.members.length === 0"
            class="text-sm text-primary-text-muted"
            data-testid="mod-clinic-members-empty"
        >
            {{ t('clinicAccount.noMembers') }}
        </p>
        <ul
            v-else
            class="flex flex-col divide-y divide-accent-bg rounded-lg border border-accent-bg"
        >
            <li
                v-for="member in props.members"
                :key="member.id"
                class="flex flex-wrap items-center gap-3 p-3"
                :data-testid="`mod-clinic-member-${member.id}`"
            >
                <span class="min-w-0 flex-1 basis-full font-medium break-all text-primary-text sm:basis-0">
                    {{ member.email }}
                </span>
                <span class="chip h-7 text-xs">{{ roleLabel(member.role) }}</span>
                <span
                    class="chip h-7 text-xs"
                    :class="member.claimed ? 'border-success/40 bg-success/10 text-success' : 'text-primary-text-muted'"
                >
                    {{ member.claimed ? t('clinicAccount.signedIn') : t('clinicAccount.invitedStatus') }}
                </span>
                <button
                    type="button"
                    class="btn btn-ghost btn-sm text-error hover:bg-error/10"
                    :data-testid="`mod-clinic-member-remove-${member.id}`"
                    :disabled="removingId !== null"
                    :aria-busy="removingId === member.id"
                    @click="askRemove(member)"
                >
                    <ButtonSpinner v-if="removingId === member.id" />
                    {{ t('clinicAccount.remove') }}
                </button>
            </li>
        </ul>
        <form
            class="flex flex-col gap-3 landscape:flex-row landscape:items-end"
            data-testid="mod-clinic-invite"
            @submit.prevent="invite"
        >
            <label class="flex flex-1 flex-col">
                <span class="field-label">{{ t('clinicAccount.email') }}</span>
                <input
                    v-model="inviteEmail"
                    type="email"
                    class="field"
                    required
                    maxlength="254"
                    autocomplete="off"
                    :placeholder="t('clinicAccount.emailPlaceholder')"
                    data-testid="mod-clinic-invite-email"
                >
            </label>
            <label class="flex flex-col landscape:w-40">
                <span class="field-label">{{ t('clinicAccount.role') }}</span>
                <select
                    v-model="inviteRole"
                    class="field"
                    data-testid="mod-clinic-invite-role"
                >
                    <option :value="ClinicMemberRole.Owner">{{ t('clinicAccount.owner') }}</option>
                    <option :value="ClinicMemberRole.Staff">{{ t('clinicAccount.staff') }}</option>
                </select>
            </label>
            <button
                type="submit"
                class="btn btn-primary min-w-32"
                :disabled="inviting"
                :aria-busy="inviting"
                data-testid="mod-clinic-invite-submit"
            >
                <ButtonSpinner v-if="inviting" />
                {{ t('clinicAccount.invite') }}
            </button>
        </form>
    </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from '#imports'
import { ClinicMemberRole } from '@findadoc/graphql'
import ButtonSpinner from '@findadoc/web-base/components/common/ButtonSpinner.vue'
import { useAppToast } from '@findadoc/web-base/composables/useAppToast'
import { inviteClinicMember, removeClinicMember, type ClinicMemberRow } from '~/utils/clinicAccounts'

/**
 * Who may sign in to one clinic's dashboard. An admin invites the owner and staff and removes anyone;
 * the owner manages staff on the site. Emits `changed` after a change so the page reloads the list.
 */
const props = defineProps<{
    facilityId: string
    members: ClinicMemberRow[]
}>()

const emit = defineEmits<{
    changed: []
}>()

const { t } = useI18n()
const toast = useAppToast()
const inviteEmail = ref('')
// A new clinic's first invite is its owner.
const inviteRole = ref<ClinicMemberRole>(ClinicMemberRole.Owner)
const inviting = ref(false)
// The member whose removal is in flight. Every Remove button waits for it.
const removingId = ref<string | null>(null)

function roleLabel(role: ClinicMemberRole): string {
    return role === ClinicMemberRole.Owner ? t('clinicAccount.owner') : t('clinicAccount.staff')
}

async function invite(): Promise<void> {
    if (inviting.value) {
        return
    }
    inviting.value = true
    const added = await inviteClinicMember(props.facilityId, inviteEmail.value, inviteRole.value)
    inviting.value = false
    if (added === null) {
        toast.error(t('clinicAccount.saveFailed'))
        return
    }
    toast.success(t('clinicAccount.invited', { email: added.email ?? '' }))
    inviteEmail.value = ''
    inviteRole.value = ClinicMemberRole.Staff
    emit('changed')
}

// Removing someone asks in a toast that stays until it is used or dismissed.
function askRemove(member: ClinicMemberRow): void {
    const label = t('clinicAccount.remove')
    toast.warning(t('clinicAccount.removeConfirm', { email: member.email ?? '' }), {
        duration: Number.POSITIVE_INFINITY,
        action: {
            label,
            altText: label,
            onClick: () => {
                void remove(member)
            }
        }
    })
}

async function remove(member: ClinicMemberRow): Promise<void> {
    if (removingId.value !== null) {
        return
    }
    removingId.value = member.id
    try {
        if (!await removeClinicMember(member.id)) {
            toast.error(t('clinicAccount.saveFailed'))
        }
        emit('changed')
    } finally {
        removingId.value = null
    }
}
</script>
