<template>
    <section
        class="card flex flex-col gap-5 p-5 shadow-card landscape:p-6"
        data-testid="listing-change-request"
    >
        <div class="flex flex-col gap-1">
            <h2 class="text-xl font-bold tracking-tight text-primary-text">
                {{ t('listing.moderated.heading') }}
            </h2>
            <p class="text-sm text-primary-text-muted">
                {{ t('listing.moderated.help') }}
            </p>
        </div>

        <dl class="grid gap-3 text-sm landscape:grid-cols-2">
            <div>
                <dt class="field-label">
                    {{ t('listing.moderated.names') }}
                </dt>
                <dd class="m-0 text-primary-text">
                    <span lang="ja">{{ facility.nameJa }}</span><br>
                    <span lang="en">{{ facility.nameEn }}</span>
                </dd>
            </div>
            <div>
                <dt class="field-label">
                    {{ t('listing.moderated.address') }}
                </dt>
                <dd
                    class="m-0 text-primary-text"
                    lang="ja"
                >
                    {{ address === null ? t('listing.moderated.noAddress') : formatAddress(address) }}
                </dd>
            </div>
        </dl>

        <div
            v-if="listing.pendingChange"
            class="flex flex-col gap-3 rounded-lg border border-accent-bg bg-accent-bg/40 p-4"
            data-testid="listing-change-pending"
        >
            <p class="m-0 font-semibold text-primary-text">
                {{ t('listing.moderated.pending', { date: formatDate(listing.pendingChange.createdDate) }) }}
            </p>
            <ul class="m-0 flex flex-col gap-1 pl-5 text-sm text-primary-text">
                <li
                    v-for="line in pendingLines"
                    :key="line"
                >
                    {{ line }}
                </li>
            </ul>
            <button
                v-if="isOwner"
                type="button"
                class="btn btn-secondary btn-sm self-start"
                :disabled="busy"
                data-testid="listing-change-withdraw"
                @click="withdraw"
            >
                {{ t('listing.moderated.withdraw') }}
            </button>
        </div>

        <form
            v-else-if="isOwner"
            class="flex flex-col gap-4"
            data-testid="listing-change-form"
            @submit.prevent="send"
        >
            <div class="flex flex-wrap gap-2">
                <label class="chip h-9 cursor-pointer gap-2">
                    <input
                        v-model="changeNames"
                        type="checkbox"
                        class="size-4 accent-primary"
                        data-testid="listing-change-names-toggle"
                    >
                    {{ t('listing.moderated.changeNames') }}
                </label>
                <label class="chip h-9 cursor-pointer gap-2">
                    <input
                        v-model="changeAddress"
                        type="checkbox"
                        class="size-4 accent-primary"
                        data-testid="listing-change-address-toggle"
                    >
                    {{ t('listing.moderated.changeAddress') }}
                </label>
            </div>

            <div
                v-if="changeNames"
                class="grid gap-3 landscape:grid-cols-2"
            >
                <label class="flex flex-col">
                    <span class="field-label">{{ t('listing.moderated.nameJa') }}</span>
                    <input
                        v-model="nameJa"
                        class="field"
                        lang="ja"
                        required
                        maxlength="200"
                        data-testid="listing-change-name-ja"
                    >
                </label>
                <label class="flex flex-col">
                    <span class="field-label">{{ t('listing.moderated.nameEn') }}</span>
                    <input
                        v-model="nameEn"
                        class="field"
                        lang="en"
                        required
                        maxlength="200"
                        data-testid="listing-change-name-en"
                    >
                </label>
            </div>

            <div
                v-if="changeAddress"
                class="flex flex-col gap-3"
            >
                <div class="grid gap-3 landscape:grid-cols-3">
                    <label class="flex flex-col">
                        <span class="field-label">{{ t('listing.moderated.postalCode') }}</span>
                        <input
                            v-model="draftAddress.postalCode"
                            class="field"
                            required
                            inputmode="numeric"
                            autocomplete="postal-code"
                            maxlength="8"
                            data-testid="listing-change-postal"
                        >
                    </label>
                    <label class="flex flex-col">
                        <span class="field-label">{{ t('listing.moderated.prefecture') }}</span>
                        <select
                            class="field"
                            :value="draftAddress.prefectureJa"
                            required
                            data-testid="listing-change-prefecture"
                            @change="onPrefecture"
                        >
                            <option
                                v-for="prefecture in prefectureOptions"
                                :key="prefecture"
                                :value="prefecture"
                            >
                                {{ prefecture }}
                            </option>
                        </select>
                    </label>
                </div>
                <div class="grid gap-3 landscape:grid-cols-2">
                    <label class="flex flex-col">
                        <span class="field-label">{{ t('listing.moderated.cityJa') }}</span>
                        <input
                            v-model="draftAddress.cityJa"
                            class="field"
                            lang="ja"
                            required
                            data-testid="listing-change-city-ja"
                        >
                    </label>
                    <label class="flex flex-col">
                        <span class="field-label">{{ t('listing.moderated.cityEn') }}</span>
                        <input
                            v-model="draftAddress.cityEn"
                            class="field"
                            lang="en"
                            required
                            data-testid="listing-change-city-en"
                        >
                    </label>
                    <label class="flex flex-col">
                        <span class="field-label">{{ t('listing.moderated.line1Ja') }}</span>
                        <input
                            v-model="draftAddress.addressLine1Ja"
                            class="field"
                            lang="ja"
                            required
                            data-testid="listing-change-line1-ja"
                        >
                    </label>
                    <label class="flex flex-col">
                        <span class="field-label">{{ t('listing.moderated.line1En') }}</span>
                        <input
                            v-model="draftAddress.addressLine1En"
                            class="field"
                            lang="en"
                            required
                            data-testid="listing-change-line1-en"
                        >
                    </label>
                    <label class="flex flex-col">
                        <span class="field-label">{{ t('listing.moderated.line2Ja') }}</span>
                        <input
                            v-model="draftAddress.addressLine2Ja"
                            class="field"
                            lang="ja"
                            data-testid="listing-change-line2-ja"
                        >
                    </label>
                    <label class="flex flex-col">
                        <span class="field-label">{{ t('listing.moderated.line2En') }}</span>
                        <input
                            v-model="draftAddress.addressLine2En"
                            class="field"
                            lang="en"
                            data-testid="listing-change-line2-en"
                        >
                    </label>
                </div>
                <label class="flex flex-col">
                    <span class="field-label">{{ t('listing.moderated.mapsUrl') }}</span>
                    <input
                        v-model="googleMapsUrl"
                        type="url"
                        class="field"
                        required
                        placeholder="https://maps.google.com/…"
                        data-testid="listing-change-maps"
                    >
                    <span class="field-hint">{{ t('listing.moderated.mapsUrlHint') }}</span>
                </label>
            </div>

            <label
                v-if="changeNames || changeAddress"
                class="flex flex-col"
            >
                <span class="field-label">{{ t('listing.moderated.note') }}</span>
                <textarea
                    v-model="note"
                    class="field field-textarea"
                    rows="2"
                    maxlength="1000"
                    data-testid="listing-change-note"
                />
            </label>

            <button
                v-if="changeNames || changeAddress"
                type="submit"
                class="btn btn-primary min-w-32 self-start"
                :disabled="busy"
                :aria-busy="busy"
                data-testid="listing-change-send"
            >
                <ButtonSpinner v-if="busy" />
                {{ t('listing.moderated.send') }}
            </button>
        </form>
    </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ClinicMemberRole, type Facility, type ManagedListing, type PhysicalAddressInput } from '@findadoc/graphql'
import ButtonSpinner from '@findadoc/web-base/components/common/ButtonSpinner.vue'
import { useAppToast } from '@findadoc/web-base/composables/useAppToast'
import { addressWithPrefecture } from '@findadoc/web-base/utils/facilityCorrection'
import { listPrefectureJapanJa } from '@findadoc/web-base/utils/prefectureNames'
import { listingErrorMessage } from '~/utils/listingErrors'
import { requestListingChange, withdrawChangeRequest } from '~/utils/listingQuery'

/**
 * Names, address, and the map pin: a moderator checks them before the site shows them, so a
 * listing cannot be moved or renamed into another clinic. One request waits at a time.
 */
const props = defineProps<{ facility: Facility, listing: ManagedListing }>()
const emit = defineEmits<{ changed: [] }>()

const { t, locale } = useI18n()
const toast = useAppToast()

const isOwner = computed(() => props.listing.role === ClinicMemberRole.Owner)
const address = computed(() => props.facility.contact.address ?? null)

type JapaneseAddress = Pick<PhysicalAddressInput, 'postalCode' | 'prefectureJa' | 'cityJa' | 'addressLine1Ja'>
  & { addressLine2Ja?: string | null }

function formatAddress(value: JapaneseAddress): string {
    const street = `${value.prefectureJa}${value.cityJa}${value.addressLine1Ja}`
    return `〒${value.postalCode} ${street} ${value.addressLine2Ja ?? ''}`.trim()
}

const changeNames = ref(false)
const changeAddress = ref(false)
const nameEn = ref('')
const nameJa = ref('')
const draftAddress = ref<PhysicalAddressInput>(emptyAddress())
const googleMapsUrl = ref('')
const note = ref('')
const busy = ref(false)

function emptyAddress(): PhysicalAddressInput {
    const current = props.facility.contact.address
    return {
        postalCode: current?.postalCode ?? '',
        prefectureEn: current?.prefectureEn ?? '',
        cityEn: current?.cityEn ?? '',
        addressLine1En: current?.addressLine1En ?? '',
        addressLine2En: current?.addressLine2En ?? '',
        prefectureJa: current?.prefectureJa ?? '',
        cityJa: current?.cityJa ?? '',
        addressLine1Ja: current?.addressLine1Ja ?? '',
        addressLine2Ja: current?.addressLine2Ja ?? ''
    }
}

function reset(): void {
    changeNames.value = false
    changeAddress.value = false
    nameEn.value = props.facility.nameEn
    nameJa.value = props.facility.nameJa
    draftAddress.value = emptyAddress()
    googleMapsUrl.value = props.facility.contact.googleMapsUrl
    note.value = ''
}

watch(() => props.facility, reset, { immediate: true })

const prefectureOptions = computed(() => {
    const current = draftAddress.value.prefectureJa
    return current !== '' && !listPrefectureJapanJa.includes(current)
        ? [current, ...listPrefectureJapanJa]
        : listPrefectureJapanJa
})

function onPrefecture(event: Event): void {
    if (event.target instanceof HTMLSelectElement) {
        draftAddress.value = addressWithPrefecture(draftAddress.value, event.target.value, true)
    }
}

function formatDate(value: string): string {
    return new Date(value).toLocaleDateString(locale.value, { dateStyle: 'medium' })
}

/** The waiting request as short lines: the names and address it asks for. */
const pendingLines = computed(() => {
    const raw = props.listing.pendingChange?.changes
    if (raw === undefined) {
        return []
    }
    const changes = JSON.parse(raw) as { nameEn?: string, nameJa?: string, address?: PhysicalAddressInput }
    const lines: string[] = []
    if (changes.nameJa !== undefined || changes.nameEn !== undefined) {
        lines.push(t('listing.moderated.pendingNames', { ja: changes.nameJa ?? '', en: changes.nameEn ?? '' }))
    }
    if (changes.address !== undefined) {
        lines.push(t('listing.moderated.pendingAddress', { address: formatAddress(changes.address) }))
    }
    return lines
})

async function send(): Promise<void> {
    if (busy.value) {
        return
    }
    busy.value = true
    const trimmed = (Object.keys(draftAddress.value) as (keyof PhysicalAddressInput)[])
        .reduce<PhysicalAddressInput>((next, key) => ({ ...next, [key]: draftAddress.value[key].trim() }), draftAddress.value)
    const result = await requestListingChange({
        facilityId: props.listing.facilityId,
        ...(changeNames.value ? { nameEn: nameEn.value.trim(), nameJa: nameJa.value.trim() } : {}),
        ...(changeAddress.value ? { address: trimmed, googleMapsUrl: googleMapsUrl.value.trim() } : {}),
        ...(note.value.trim() === '' ? {} : { note: note.value.trim() })
    })
    busy.value = false
    if (!result.ok) {
        toast.error(listingErrorMessage(result.errorCode, t))
        return
    }
    toast.success(t('listing.moderated.sent'))
    emit('changed')
}

async function withdraw(): Promise<void> {
    const pending = props.listing.pendingChange
    if (busy.value || !pending) {
        return
    }
    busy.value = true
    const result = await withdrawChangeRequest(pending.id)
    busy.value = false
    if (!result.ok) {
        toast.error(listingErrorMessage(result.errorCode, t))
        return
    }
    toast.success(t('listing.moderated.withdrawn'))
    emit('changed')
}
</script>
