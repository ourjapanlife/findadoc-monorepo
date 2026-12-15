<template>
    <div
        class="flex flex-col gap-3"
        data-testid="mod-facility-professionals"
    >
        <p
            v-if="!rows.length"
            class="text-sm text-primary-text-muted"
            data-testid="mod-facility-professionals-empty"
        >
            {{ t('modFacilitySection.professionalsEmpty') }}
        </p>
        <ul
            v-else
            class="flex flex-col gap-2"
        >
            <li
                v-for="row in rows"
                :key="row.id"
                class="flex items-center gap-3 rounded-lg border px-3 py-2.5"
                :class="row.state === PROFESSIONAL_LINK_STATE.added
                    ? 'border-primary bg-primary/5'
                    : 'border-accent-bg bg-secondary-bg'"
                data-testid="mod-facility-professional-row"
                :data-state="row.state"
                :data-professional-id="row.id"
            >
                <div class="flex min-w-0 flex-1 flex-col">
                    <span
                        class="font-semibold text-primary-text"
                        :class="row.state === PROFESSIONAL_LINK_STATE.removing ? 'text-primary-text-muted line-through' : ''"
                    >
                        {{ displayName(row.id) }}
                    </span>
                    <span class="text-xs text-primary-text-muted">{{ row.id }}</span>
                </div>
                <span
                    v-if="row.state === PROFESSIONAL_LINK_STATE.added"
                    class="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-text-inverted"
                    data-testid="mod-facility-professional-new"
                >
                    {{ t('modFacilitySection.professionalNew') }}
                </span>
                <span
                    v-if="row.state === PROFESSIONAL_LINK_STATE.removing"
                    class="text-xs text-primary-text-muted"
                >
                    {{ t('modFacilitySection.professionalRemoving') }}
                </span>
                <button
                    v-if="row.state === PROFESSIONAL_LINK_STATE.removing"
                    type="button"
                    class="btn btn-secondary btn-sm mod-edit-only"
                    :aria-label="t('modFacilitySection.professionalUndoLabel', { name: displayName(row.id) })"
                    data-testid="mod-facility-professional-undo"
                    @click="undo(row.id)"
                >
                    {{ t('modFacilitySection.professionalUndo') }}
                </button>
                <button
                    v-else
                    type="button"
                    class="mod-edit-only flex size-8 shrink-0 items-center justify-center rounded-sm text-lg font-bold
                        text-primary-text-muted hover:text-primary"
                    :aria-label="t('modFacilitySection.professionalRemove', { name: displayName(row.id) })"
                    data-testid="mod-facility-professional-remove"
                    @click="remove(row.id)"
                >
                    <span aria-hidden="true">×</span>
                </button>
            </li>
        </ul>
        <div class="mod-edit-only flex flex-col">
            <label
                :for="searchInputId"
                class="field-label"
            >
                {{ t('modFacilitySection.professionalsSearchLabel') }}
                <ModOptionalMark />
            </label>
            <ModSearchBar
                v-model="searchSelection"
                :input-id="searchInputId"
                data-testid="mod-facility-section-doctor-search"
                :place-holder-text="t('modFacilitySection.placeholderTextHealthcareProfessionalSearchbar')"
                :no-match-text="t('modFacilitySection.noHealthcareProfessionalFound')"
                :fields-to-display-callback="professionalLabel"
                :default-suggestions="defaultSuggestions"
                :searching="search.pending.value"
                :search-failed="search.failed.value"
                @search-input-blur="search.cancel"
                @search-input-change="search"
            />
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { useI18n } from '#imports'
import type { HealthcareProfessional, Relationship } from '@findadoc/graphql'
import { useHealthcareProfessionalsStore } from '~/stores/healthcareProfessionalsStore'
import { useDirectoryPickerSearch } from '~/composables/useDirectoryPickerSearch'
import { useModerationFormEditing } from '~/composables/useModerationFormMode'
import { fetchHealthcareProfessionalsWithCount } from '~/utils/graphqlHelpers'
import { formatFirstLocalizedFullName } from '@findadoc/web-base/utils/nameUtils'
import { toastModerationLoadError } from '~/utils/moderationListToast'
import {
    PROFESSIONAL_LINK_STATE,
    addProfessionalLink,
    professionalLinkRows,
    removeProfessionalLink,
    undoProfessionalRemoval
} from '~/utils/facilityProfessionalLinks'
import ModSearchBar from '~/components/moderation-panel/ModSearchBar.vue'

/**
 * One list of the professionals at this clinic. Saved links show first. A new link is tagged New
 * and can be dropped with ×. Removing a saved link strikes it through until Update, with Undo.
 */
const props = defineProps<{
    linkedIds: string[]
}>()
const relations = defineModel<Relationship[]>({ required: true })

const { t } = useI18n()
const isEditing = useModerationFormEditing()
const healthcareProfessionalsStore = useHealthcareProfessionalsStore()
const searchInputId = `mod-facility-professional-search-${useId()}`

// Names for every id in the list: saved links are loaded by id, new ones come from the search.
const known = ref(new Map<string, HealthcareProfessional>())
let linkedRequest = 0

const rows = computed(() => professionalLinkRows(props.linkedIds, relations.value))
const defaultSuggestions = computed(() => healthcareProfessionalsStore.healthcareProfessionalsData)
const search = useDirectoryPickerSearch(query => healthcareProfessionalsStore.searchHealthcareProfessionals(query))

/** The search shows a check on everyone in the list who is not being removed. */
const searchSelection = computed<HealthcareProfessional[]>({
    get: () => rows.value
        .filter(row => row.state !== PROFESSIONAL_LINK_STATE.removing)
        .flatMap(row => known.value.get(row.id) ?? []),
    set: next => {
        const nextIds = new Set(next.map(professional => professional.id))
        const shownIds = new Set(searchSelection.value.map(professional => professional.id))
        let nextRelations = relations.value
        for (const professional of next) {
            known.value.set(professional.id, professional)
            if (!shownIds.has(professional.id)) {
                nextRelations = addProfessionalLink(props.linkedIds, nextRelations, professional.id)
            }
        }
        for (const id of shownIds) {
            if (!nextIds.has(id)) {
                nextRelations = removeProfessionalLink(props.linkedIds, nextRelations, id)
            }
        }
        relations.value = nextRelations
    }
})

function professionalLabel(professional: HealthcareProfessional): string[] {
    return [formatFirstLocalizedFullName(professional.names)]
}

function displayName(id: string): string {
    const professional = known.value.get(id)
    return professional ? formatFirstLocalizedFullName(professional.names) || id : id
}

function remove(id: string) {
    if (isEditing.value) {
        relations.value = removeProfessionalLink(props.linkedIds, relations.value, id)
    }
}

function undo(id: string) {
    if (isEditing.value) {
        relations.value = undoProfessionalRemoval(relations.value, id)
    }
}

async function loadLinked(ids: string[]) {
    const request = ++linkedRequest
    const missing = ids.filter(id => !known.value.has(id))
    if (!missing.length) {
        return
    }
    try {
        const { filteredSearchResults } = await fetchHealthcareProfessionalsWithCount({
            ids: missing,
            offset: 0,
            limit: missing.length
        })
        if (request !== linkedRequest) {
            return
        }
        for (const professional of filteredSearchResults) {
            known.value.set(professional.id, professional)
        }
    } catch (error) {
        if (request !== linkedRequest) {
            return
        }
        console.error('Loading linked professionals failed', error)
        toastModerationLoadError('moderationListErrors.linkedProfessionals')
    }
}

watch(() => props.linkedIds, ids => {
    void loadLinked(ids)
}, { immediate: true })
</script>
