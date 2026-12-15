<template>
    <div
        v-if="urlIsValid"
        class="mod-span-2 flex flex-col gap-2 rounded-lg border border-accent-bg bg-secondary-bg p-3"
        data-testid="mod-maps-link-tools"
    >
        <div class="flex flex-wrap gap-2">
            <OpenMapsButton
                :href="url"
                data-testid="mod-open-maps-link"
            />
            <button
                type="button"
                class="btn btn-secondary btn-sm mod-edit-only"
                data-testid="mod-fill-from-maps"
                :aria-busy="filling"
                :disabled="filling"
                @click="fillEmptyFields"
            >
                <ButtonSpinner v-if="filling" />
                {{ t('modFacilitySection.fillFromMaps') }}
            </button>
        </div>
        <p class="mod-edit-only text-sm text-primary-text-muted">
            {{ t('modFacilitySection.fillFromMapsHint') }}
        </p>
        <p
            v-if="status"
            class="text-sm text-primary-text"
            role="status"
            data-testid="mod-fill-from-maps-status"
        >
            {{ status }}
        </p>
        <p
            v-if="cityToPick"
            class="text-sm text-primary-text"
            data-testid="mod-fill-from-maps-pick-city"
        >
            {{ t('modFacilitySection.fillFromMapsPickCity') }}
        </p>
    </div>
</template>

<script setup lang="ts">
import ButtonSpinner from '@findadoc/web-base/components/common/ButtonSpinner.vue'
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import OpenMapsButton from '@findadoc/web-base/components/common/OpenMapsButton.vue'
import { fetchCities } from '@findadoc/web-base/utils/cityOptions'
import { parseMapsPlace, validateGoogleMapsUrlInput } from '@findadoc/web-base/utils/formValidations'
import {
    fillEmptyFacilityFields,
    mapsFilledFields,
    officialCityPatch,
    withoutCity,
    withoutFilledFields,
    type FacilityMapsFillTarget,
    type MapsFillField
} from '~/utils/mapsAutofill'
import { fetchMapsPlaceDetails, type MapsPlaceDetails } from '@findadoc/web-base/utils/mapsPlaceDetails'

const props = defineProps<{
    url: string
    current: FacilityMapsFillTarget
}>()

const emit = defineEmits<{
    apply: [patch: Partial<FacilityMapsFillTarget>]
}>()

const { t, locale } = useI18n()
const filling = ref(false)
const status = ref('')
const cityToPick = ref(false)

// Literal keys, so the unused-key cleaner sees them.
const MAPS_FILL_FIELD_LABELS: Record<MapsFillField, string> = {
    nameEn: 'modFacilitySection.labelFacilityNameEn',
    nameJa: 'modFacilitySection.labelFacilityNameJa',
    postalCode: 'modFacilitySection.labelFacilityPostalCode',
    prefecture: 'modFacilitySection.labelFacilityPrefecture',
    city: 'modFacilitySection.labelFacilityCity',
    addressLine1En: 'modFacilitySection.labelFacilityAddressLine1En',
    addressLine1Ja: 'modFacilitySection.labelFacilityAddressLine1Ja',
    pin: 'modFacilitySection.mapPinHeading'
}
const urlIsValid = computed(() => validateGoogleMapsUrlInput(props.url))

async function fillEmptyFields() {
    filling.value = true
    status.value = ''
    cityToPick.value = false
    const parsed = parseMapsPlace(props.url)
    let english: MapsPlaceDetails | null = null
    let japanese: MapsPlaceDetails | null = null
    let failed = false

    try {
        const places = await Promise.all([
            fetchMapsPlaceDetails(props.url, 'en'),
            fetchMapsPlaceDetails(props.url, 'ja')
        ])
        english = places[0]
        japanese = places[1]
    } catch (error) {
        failed = true
        console.error('Reading a Maps link for autofill failed', error)
    }

    const placesPin = pinFrom(japanese) ?? pinFrom(english)
    const urlPin = parsed !== null && parsed.latitude !== null && parsed.longitude !== null
        ? { latitude: parsed.latitude, longitude: parsed.longitude }
        : null
    const pin = placesPin ?? urlPin
    let patch = fillEmptyFacilityFields(props.current, {
        nameEn: english?.name ?? null,
        nameJa: japanese?.name ?? null,
        postalCode: japanese?.postalCode ?? english?.postalCode ?? null,
        prefectureEn: english?.prefecture ?? null,
        prefectureJa: japanese?.prefecture ?? null,
        cityEn: english?.city ?? null,
        cityJa: japanese?.city ?? null,
        streetEn: english?.street ?? null,
        streetJa: japanese?.street ?? null,
        latitude: pin?.latitude ?? null,
        longitude: pin?.longitude ?? null
    })
    const placesCity = Boolean(patch.cityEn ?? patch.cityJa)
    patch = await matchOfficialCity(patch)

    filling.value = false
    reportFill(patch, failed, placesCity && patch.cityId === undefined)
}

/** Applies the patch and names the fields it filled, so the moderator knows which ones to check. */
function reportFill(patch: Partial<FacilityMapsFillTarget>, failed: boolean, cityNotMatched: boolean) {
    const fields = mapsFilledFields(patch)
    cityToPick.value = cityNotMatched
    if (fields.length === 0) {
        status.value = failed
            ? t('modFacilitySection.fillFromMapsFailed')
            : t('modFacilitySection.fillFromMapsNone')
        return
    }
    emit('apply', patch)
    const names = new Intl.ListFormat(String(locale.value), { type: 'conjunction' })
        .format(fields.map(field => t(MAPS_FILL_FIELD_LABELS[field])))
    status.value = t('modFacilitySection.fillFromMapsFilled', { fields: names })
}

function pinFrom(place: MapsPlaceDetails | null): { latitude: number, longitude: number } | null {
    if (place === null || place.latitude === null || place.longitude === null) {
        return null
    }
    if (!Number.isFinite(place.latitude) || !Number.isFinite(place.longitude)) {
        return null
    }
    return { latitude: place.latitude, longitude: place.longitude }
}

async function matchOfficialCity(patch: Partial<FacilityMapsFillTarget>): Promise<Partial<FacilityMapsFillTarget>> {
    const prefectureEn = (patch.prefectureEn ?? props.current.prefectureEn).trim()
    if ((!patch.cityEn && !patch.cityJa) || !prefectureEn) {
        return patch
    }

    try {
        const cities = await fetchCities(prefectureEn)
        const current = props.current
        return officialCityPatch(current, withoutFilledFields(current, patch), cities)
    } catch (error) {
        console.error('Matching a Maps city failed', error)
        return withoutCity(withoutFilledFields(props.current, patch))
    }
}
</script>
