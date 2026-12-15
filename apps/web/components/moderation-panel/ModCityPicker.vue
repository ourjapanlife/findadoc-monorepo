<template>
    <div class="flex flex-col">
        <label
            :for="id"
            class="field-label"
        >
            {{ label }}
            <span
                v-if="!required"
                class="ml-1 font-normal text-primary-text-muted"
            >
                ({{ t('modInputField.optional') }})
            </span>
        </label>
        <p
            v-if="hintText"
            :id="hintId"
            class="mb-1.5 font-sans text-xs text-primary-text-muted"
            :data-testid="testId ? `${testId}-hint` : undefined"
        >
            {{ hintText }}
        </p>
        <div class="relative flex items-center">
            <input
                :id="id"
                ref="inputElement"
                type="text"
                role="combobox"
                autocomplete="off"
                aria-autocomplete="list"
                :aria-expanded="listVisible"
                :aria-controls="listId"
                :aria-activedescendant="activeOptionId"
                :value="inputValue"
                :placeholder="placeholder"
                :required="required"
                v-bind="inputAttributes"
                :disabled="disabled"
                :data-testid="testId"
                :data-city-id="cityId || undefined"
                class="field pr-10"
                :class="isEditing ? 'disabled:cursor-not-allowed disabled:opacity-60' : ''"
                @focus="openList"
                @input="onInput"
                @blur="onBlur"
                @keydown.down.prevent="moveActive(1)"
                @keydown.up.prevent="moveActive(-1)"
                @keydown.enter="chooseActive"
                @keydown.esc="closeList"
            >
            <button
                v-if="selectedCity && isEditing"
                type="button"
                class="absolute right-2 flex size-8 items-center justify-center rounded-sm text-primary-text-muted
                    hover:text-primary"
                :aria-label="t('modFacilitySection.cityClear')"
                :data-testid="testId ? `${testId}-clear` : undefined"
                @click="choose(null)"
            >
                <span aria-hidden="true">×</span>
            </button>
        </div>
        <ul
            v-show="listVisible"
            :id="listId"
            role="listbox"
            :aria-label="label"
            class="mt-1 max-h-64 overflow-y-auto rounded-lg border border-accent-bg bg-primary-bg shadow-raised"
        >
            <!-- Options are worked from the combobox input (arrows, Enter) and never focused: no key handler. -->
            <!-- eslint-disable-next-line vuejs-accessibility/click-events-have-key-events -->
            <li
                v-for="(city, index) in matches"
                :id="`${listId}-${index}`"
                :key="city.id"
                role="option"
                :aria-selected="city.id === cityId"
                class="cursor-pointer px-3 py-2 text-sm text-primary-text"
                :class="index === activeIndex ? 'bg-accent-bg' : ''"
                :data-testid="testId ? `${testId}-option` : undefined"
                :data-city-id="city.id"
                @mousedown.prevent
                @click="choose(city)"
            >
                {{ city.nameEn }} · {{ city.nameJa }}
            </li>
        </ul>
        <p
            v-if="listOpen && !loading && matches.length === 0"
            class="mt-1.5 font-sans text-xs text-primary-text-muted"
            role="status"
        >
            {{ t('modFacilitySection.cityNoMatch') }}
        </p>
        <ModFieldError
            v-if="required"
            :id="cityField.errorId"
            :message="cityField.visibleError.value"
        />
        <p
            v-if="loadError"
            class="mt-1.5 font-sans text-xs text-error"
        >
            {{ t('modFacilitySection.cityListUnavailable') }}
        </p>
    </div>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from 'vue'
import { fetchCities, filterCityOptions, type CityOption } from '@findadoc/web-base/utils/cityOptions'
import { useModerationFormEditing } from '~/composables/useModerationFormMode'
import { useModerationFormField } from '~/composables/useModerationFormValidation'
import ModFieldError from '~/components/moderation-panel/ModFieldError.vue'

/**
 * A searchable city field. It lists the official cities of one prefecture, and typing narrows the list.
 * The picked city shows in both languages. A field with no prefecture stays disabled and says why.
 */
const props = defineProps<{
    id: string
    label: string
    prefectureEn: string
    cityId: string
    testId?: string
    required?: boolean
    /** Shown under the label while a prefecture is chosen, such as how wards roll up to their city. */
    hint?: string
}>()

const emit = defineEmits<{
    select: [city: CityOption | null]
}>()

const { t } = useI18n()
const isEditing = useModerationFormEditing()
const cityField = useModerationFormField({
    id: props.id,
    label: () => props.label,
    required: () => props.required,
    error: () => props.required && !props.cityId ? t('modInputField.chooseOne') : undefined
})
const cities = ref<CityOption[]>([])
const loading = ref(false)
const loadError = ref(false)
const query = ref('')
const listOpen = ref(false)
const activeIndex = ref(0)
let loadRequest = 0

const listId = `${props.id}-options`
const hintId = `${props.id}-hint`
const hasPrefecture = computed(() => props.prefectureEn.trim() !== '')
const disabled = computed(() => !hasPrefecture.value || loading.value || !isEditing.value)
const selectedCity = computed(() => cities.value.find(city => city.id === props.cityId))
const matches = computed(() => filterCityOptions(cities.value, query.value))
const listVisible = computed(() => listOpen.value && matches.value.length > 0)
const activeOptionId = computed(() => listVisible.value ? `${listId}-${activeIndex.value}` : undefined)
const inputValue = computed(() => {
    if (listOpen.value) {
        return query.value
    }
    return selectedCity.value ? `${selectedCity.value.nameEn} · ${selectedCity.value.nameJa}` : ''
})
const hintText = computed(() => hasPrefecture.value ? props.hint : t('modFacilitySection.cityChoosePrefectureFirst'))
const placeholder = computed(() => hasPrefecture.value
    ? t('modFacilitySection.citySearchPlaceholder')
    : t('modFacilitySection.cityChoosePrefectureFirst'))
const inputAttributes = computed(() => {
    const attributes = cityField.controlAttributes.value
    const describedBy = [hintText.value ? hintId : '', attributes['aria-describedby'] ?? '']
        .filter(Boolean)
        .join(' ')
    return { ...attributes, 'aria-describedby': describedBy || undefined }
})

async function loadCities() {
    const request = ++loadRequest
    if (!hasPrefecture.value) {
        cities.value = []
        loadError.value = false
        return
    }

    loading.value = true
    loadError.value = false
    try {
        const nextCities = await fetchCities(props.prefectureEn)
        if (request !== loadRequest) {
            return
        }
        cities.value = nextCities
    } catch (error) {
        if (request !== loadRequest) {
            return
        }
        console.error('Loading cities failed', error)
        cities.value = []
        loadError.value = true
    } finally {
        if (request === loadRequest) {
            loading.value = false
        }
    }
}

function openList() {
    query.value = ''
    activeIndex.value = 0
    listOpen.value = true
}

function closeList() {
    listOpen.value = false
    query.value = ''
}

function onInput(event: Event) {
    if (!(event.target instanceof HTMLInputElement)) {
        return
    }
    query.value = event.target.value
    activeIndex.value = 0
    listOpen.value = true
}

function onBlur() {
    closeList()
    cityField.touch()
}

function moveActive(step: number) {
    if (!listOpen.value) {
        openList()
        return
    }
    const count = matches.value.length
    if (count === 0) {
        return
    }
    activeIndex.value = (activeIndex.value + step + count) % count
}

function chooseActive(event: KeyboardEvent) {
    const city = matches.value[activeIndex.value]
    if (!listOpen.value || !city) {
        return
    }
    // Enter picks the city instead of submitting a surrounding form.
    event.preventDefault()
    choose(city)
}

function choose(city: CityOption | null) {
    closeList()
    cityField.touch()
    emit('select', city)
}

watch(() => props.prefectureEn, () => {
    void loadCities()
}, { immediate: true })
</script>
