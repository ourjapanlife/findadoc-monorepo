import type { Maybe } from 'graphql/jsutils/Maybe'
import { defineStore } from 'pinia'
import { reactive, ref, type Ref, computed } from 'vue'
import { gql } from 'graphql-request'
import { fetchHealthcareProfessionalById, fetchHealthcareProfessionalsWithCount } from '../utils/graphqlHelpers'
import { DIRECTORY_PICKER_LIMIT } from '../utils/moderationSearchUtils'
import { professionalSelection } from '@findadoc/web-base/utils/graphqlSelection'
import { ArchiveFilter,
    type Degree,
    Gender,
    LicenseReviewStatus,
    NameReviewStatus,
    type Specialty,
    Locale, type HealthcareProfessional,
    type LocalizedNameInput,
    type Mutation,
    type MutationUpdateHealthcareProfessionalArgs,
    type Relationship,
    RelationshipAction,
    type CreateHealthcareProfessionalInput,
    type MutationCreateHealthcareProfessionalArgs,
    type UpdateHealthcareProfessionalInput } from '@findadoc/graphql'
import { gqlClient, graphQLClientRequestWithRetry } from '@findadoc/web-base/utils/graphql'
import { stableStringify } from '@findadoc/web-base/utils/stableStringify'
import { usePersistentFilters } from '~/composables/usePersistentFilters'
import {
    DEFAULT_MODERATION_PAGE_SIZE,
    loadPageInRange,
    MODERATION_PAGE_SIZES,
    nextListOrder,
    orderByInput,
    type ListOrder
} from '~/utils/moderationTable'
import { SEARCH_DEBOUNCE_MS } from '@findadoc/web-base/utils/searchDelay'
import type { ModerationListState } from '~/utils/moderationListQuery'
import { useLocaleStore } from '@findadoc/web-base/stores/localeStore'
import type { ServerResponse } from '@findadoc/web-base/typedefs/serverResponse'
import { useTranslation } from '@findadoc/web-base/composables/useTranslation'
import { toastModerationLoadError } from '~/utils/moderationListToast'
import { fetchCorrectionFacilityNames, type CorrectionFacilityName } from '~/utils/moderationCorrections'
import { hasServerErrors } from '~/utils/moderationUtils'

function healthcareProfessionalUpdatePatch(
    current: HealthcareProfessional,
    next: HealthcareProfessional,
    facilityIds: Relationship[]
): UpdateHealthcareProfessionalInput {
    const patch: UpdateHealthcareProfessionalInput = {}

    if ((next.additionalInfoForPatients ?? '') !== (current.additionalInfoForPatients ?? '')) {
        patch.additionalInfoForPatients = next.additionalInfoForPatients ?? ''
    }
    if (stableStringify(next.degrees ?? []) !== stableStringify(current.degrees ?? [])) {
        patch.degrees = next.degrees ?? []
    }
    if (next.gender !== current.gender) {
        patch.gender = next.gender
    }
    if ((next.licenseReview ?? null) !== (current.licenseReview ?? null)) {
        patch.licenseReview = next.licenseReview ?? null
    }
    if (stableStringify(next.names ?? []) !== stableStringify(current.names ?? [])) {
        patch.names = next.names ?? []
    }
    if (stableStringify(next.specialties ?? []) !== stableStringify(current.specialties ?? [])) {
        patch.specialties = next.specialties ?? []
    }
    if (stableStringify(next.spokenLanguages ?? []) !== stableStringify(current.spokenLanguages ?? [])) {
        patch.spokenLanguages = next.spokenLanguages ?? []
    }
    if (facilityIds.length > 0) {
        patch.facilityIds = facilityIds
    }

    return patch
}

/**
 * Whether the edit form holds a change Update would save. It asks the same patch Update sends,
 * so no field can change without enabling Update.
 */
export function healthcareProfessionalHasChanges(current: HealthcareProfessional, next: HealthcareProfessional): boolean {
    return Object.keys(healthcareProfessionalUpdatePatch(current, next, [])).length > 0
      || !arraysAreEqual(next.facilityIds ?? [], current.facilityIds ?? [])
}

/**
 * Languages a new professional starts with. A doctor practising in Japan speaks Japanese,
 * so the create form preselects it; the moderator can still remove it.
 */
export function defaultSpokenLanguages(): Locale[] {
    return [Locale.JaJp]
}

/** The professional review queues the moderation review chip offers. */
export const PROFESSIONAL_REVIEW_QUEUE = {
    License: 'LICENSE',
    Name: 'NAME'
} as const

export type ProfessionalReviewQueue = typeof PROFESSIONAL_REVIEW_QUEUE[keyof typeof PROFESSIONAL_REVIEW_QUEUE]

export const useHealthcareProfessionalsStore = defineStore(
    'healthcareProfessionalsStore',
    () => {
        const localeStore = useLocaleStore()

        const healthcareProfessionalsData: Ref<HealthcareProfessional[]> = ref([])
        const selectedHealthcareProfessionalId: Ref<string> = ref('')
        const selectedHealthcareProfessionalData: Ref<HealthcareProfessional | undefined> = ref()
        // Used for store the total number of healthcare professionals found by the current search query.
        const totalHealthcareProfessionalsCount: Ref<number> = ref(0)
        // Used for store the starting index (offset) for the current page of results.
        // The page lives in the URL (?page=), not in storage. The list restores it from there.
        const currentOffset: Ref<number> = ref(0)
        const itemsPerPage = usePersistentFilters(
            'professionals',
            'pageSize',
            DEFAULT_MODERATION_PAGE_SIZE,
            MODERATION_PAGE_SIZES
        )
        const listSearchQuery = ref('')
        // Archived professionals are hidden from the public. ACTIVE is the default list.
        const archiveFilter = ref<ArchiveFilter>(ArchiveFilter.Active)
        const listOrder: Ref<ListOrder | null> = ref(null)
        // The review chip: at most one of these is on. Not kept between visits: a filter
        // left on from an earlier visit looked like an empty list.
        const licenseReviewFilter: Ref<LicenseReviewStatus | null> = ref(null)
        // Names the backfill generated or could not fill.
        const nameReviewFilter: Ref<NameReviewStatus | null> = ref(null)
        const healthcareProfessionalList: Ref<HealthcareProfessional[]> = ref([])
        const filteredHealthcareProfessionalsData = computed(() => healthcareProfessionalList.value)
        let professionalSearchTimer: ReturnType<typeof setTimeout> | undefined
        let professionalListRequest = 0
        // Names of the clinics linked to professionals on the moderation list, by facility id.
        const linkedFacilityNames: Ref<Record<string, CorrectionFacilityName>> = ref({})
        /** True while the latest list request is in flight, so the table shows skeleton rows instead of "no results". */
        const isListLoading: Ref<boolean> = ref(false)
        /** True from a search keystroke until its request starts. Until then the rows are for the old search. */
        const isListSearchPending: Ref<boolean> = ref(false)
        /** True when the latest list request failed. The table shows an error with Retry. */
        const listError: Ref<boolean> = ref(false)
        const hasNextPage = computed(() => currentOffset.value + itemsPerPage.value < totalHealthcareProfessionalsCount.value)
        const hasPrevPage = computed(() => currentOffset.value > 0)
        const healthcareProfessionalSectionFields = reactive<HealthcareProfessional>({
            __typename: 'HealthcareProfessional',
            additionalInfoForPatients: '',
            createdDate: '',
            degrees: [],
            additionalCredentials: [],
            facilityIds: [],
            // Nobody has checked a professional's gender until a moderator sets it.
            gender: Gender.Unknown,
            id: '', // Empty string, assuming the ID will be set later
            licenseReview: null,
            nameReview: null,
            names: [],
            primaryLicense: null,
            specialties: [],
            spokenLanguages: [],
            updatedDate: ''
        })

        const createHealthcareProfessionalSectionFields: CreateHealthcareProfessionalInput = reactive({
            degrees: [] as Degree[],
            facilityIds: [] as string[],
            gender: Gender.Unknown,
            names: [] as LocalizedNameInput[],
            specialties: [] as Specialty[],
            spokenLanguages: defaultSpokenLanguages(),
            additionalInfoForPatients: ''
        })

        /** Bumped when the section fields match what is saved, after a load or an Update, so its unsaved-changes check resets. */
        const unsavedChangesResetTick: Ref<number> = ref(0)

        /** Marks the professional section fields as matching the saved record. */
        function markSectionFieldsSaved() {
            unsavedChangesResetTick.value++
        }

        function setSelectedHealthcareProfessional(healthcareProfessionalId: string) {
            selectedHealthcareProfessionalId.value = healthcareProfessionalId
            const inModerationList = healthcareProfessionalList.value.find(professional =>
                professional.id === healthcareProfessionalId)
            const inPickerCache = healthcareProfessionalsData.value.find(professional =>
                professional.id === healthcareProfessionalId)
            const foundHP = inModerationList ?? inPickerCache
            selectedHealthcareProfessionalData.value = foundHP
            if (foundHP) {
                updateHealthcareProfessionalSectionFields(foundHP)
            }
        }

        // Counts loadSelectedHealthcareProfessional calls, so a slow answer for an older id is dropped.
        let selectedHealthcareProfessionalLoads = 0

        /** Drops a load still in flight, so it cannot fill the fields of the screen opened next. */
        function cancelSelectedHealthcareProfessionalLoad() {
            selectedHealthcareProfessionalLoads++
        }

        /**
         * Selects the professional an edit form shows and fills its fields. After a reload or a
         * shared link the professional may not be on the page in memory, so it is fetched by id.
         * Returns undefined when it does not exist, the request failed, or a newer load started.
         */
        async function loadSelectedHealthcareProfessional(
            healthcareProfessionalId: string
        ): Promise<HealthcareProfessional | undefined> {
            const load = ++selectedHealthcareProfessionalLoads
            setSelectedHealthcareProfessional(healthcareProfessionalId)
            if (selectedHealthcareProfessionalData.value !== undefined) {
                return selectedHealthcareProfessionalData.value
            }
            let loaded: HealthcareProfessional | undefined
            try {
                loaded = await fetchHealthcareProfessionalById(healthcareProfessionalId)
            } catch (error) {
                console.error(`Error fetching healthcare professional: ${JSON.stringify(error)}`)
            }
            if (load !== selectedHealthcareProfessionalLoads) {
                return undefined
            }
            // eslint-disable-next-line require-atomic-updates -- the load counter above drops a stale answer
            selectedHealthcareProfessionalData.value = loaded
            if (loaded !== undefined) {
                updateHealthcareProfessionalSectionFields(loaded)
            }
            return loaded
        }

        function updateHealthcareProfessionalSectionFields(healthcareProfessional: HealthcareProfessional) {
            // eslint-disable-next-line no-underscore-dangle
            healthcareProfessionalSectionFields.__typename = 'HealthcareProfessional'
            healthcareProfessionalSectionFields.additionalInfoForPatients = healthcareProfessional.additionalInfoForPatients
            healthcareProfessionalSectionFields.createdDate = healthcareProfessional.createdDate
            healthcareProfessionalSectionFields.degrees = healthcareProfessional.degrees
            healthcareProfessionalSectionFields.additionalCredentials = healthcareProfessional.additionalCredentials ?? []
            healthcareProfessionalSectionFields.licenseReview = healthcareProfessional.licenseReview ?? null
            healthcareProfessionalSectionFields.primaryLicense = healthcareProfessional.primaryLicense ?? null
            healthcareProfessionalSectionFields.nameReview = healthcareProfessional.nameReview ?? null
            healthcareProfessionalSectionFields.facilityIds = healthcareProfessional.facilityIds
            healthcareProfessionalSectionFields.gender = healthcareProfessional.gender
            healthcareProfessionalSectionFields.id = healthcareProfessional.id
            healthcareProfessionalSectionFields.names = healthcareProfessional.names
            healthcareProfessionalSectionFields.specialties = healthcareProfessional.specialties
            healthcareProfessionalSectionFields.spokenLanguages = healthcareProfessional.spokenLanguages
            healthcareProfessionalSectionFields.updatedDate = healthcareProfessional.updatedDate
        }

        function resetHealthcareProfessionalSectionFields() {
            // eslint-disable-next-line no-underscore-dangle
            healthcareProfessionalSectionFields.__typename = 'HealthcareProfessional'
            healthcareProfessionalSectionFields.additionalInfoForPatients = ''
            healthcareProfessionalSectionFields.createdDate = ''
            healthcareProfessionalSectionFields.degrees = []
            healthcareProfessionalSectionFields.additionalCredentials = []
            healthcareProfessionalSectionFields.licenseReview = null
            healthcareProfessionalSectionFields.primaryLicense = null
            healthcareProfessionalSectionFields.nameReview = null
            healthcareProfessionalSectionFields.facilityIds = []
            healthcareProfessionalSectionFields.gender = Gender.Unknown
            healthcareProfessionalSectionFields.id = ''
            healthcareProfessionalSectionFields.names = []
            healthcareProfessionalSectionFields.specialties = []
            healthcareProfessionalSectionFields.spokenLanguages = []
            healthcareProfessionalSectionFields.updatedDate = ''
        }

        async function searchHealthcareProfessionals(query: string): Promise<HealthcareProfessional[]> {
            const trimmed = query.trim()
            const { filteredSearchResults } = await fetchHealthcareProfessionalsWithCount({
                offset: 0,
                limit: DIRECTORY_PICKER_LIMIT,
                ...(trimmed ? { query: trimmed } : {})
            })
            return filteredSearchResults
        }

        async function getHealthcareProfessionals() {
            try {
                healthcareProfessionalsData.value = await searchHealthcareProfessionals('')
            } catch (error) {
                console.error(`Error fetching healthcare professionals: ${JSON.stringify(error)}`)
                toastModerationLoadError('moderationListErrors.professionals')
                healthcareProfessionalsData.value = []
            }
        }

        function applyProfessionalPage(offset: number, rows: HealthcareProfessional[], totalCount: number) {
            currentOffset.value = offset
            healthcareProfessionalList.value = rows
            totalHealthcareProfessionalsCount.value = totalCount
        }

        /** Loads the clinic names this page links to. A failure leaves the column empty, not the list. */
        async function loadLinkedFacilityNames(professionals: readonly HealthcareProfessional[]) {
            const missing = professionals
                .flatMap(professional => professional.facilityIds)
                .filter(id => linkedFacilityNames.value[id] === undefined)
            if (missing.length === 0) {
                return
            }
            try {
                const names = await fetchCorrectionFacilityNames(missing)
                linkedFacilityNames.value = { ...linkedFacilityNames.value, ...names }
            } catch (error) {
                console.error(`Error fetching linked facility names: ${JSON.stringify(error)}`)
            }
        }

        async function loadHealthcareProfessionalList() {
            const request = ++professionalListRequest
            isListLoading.value = true
            listError.value = false
            const query = listSearchQuery.value.trim()
            const orderBy = orderByInput(listOrder.value)
            try {
                const page = await loadPageInRange(
                    currentOffset.value,
                    itemsPerPage.value,
                    async offset => {
                        const filters = {
                            offset,
                            limit: itemsPerPage.value,
                            archive: archiveFilter.value,
                            ...(query ? { query } : {}),
                            ...(orderBy === null ? {} : { orderBy }),
                            ...(licenseReviewFilter.value ? { licenseReview: licenseReviewFilter.value } : {}),
                            ...(nameReviewFilter.value ? { nameReview: nameReviewFilter.value } : {})
                        }
                        const { filteredSearchResults, totalCount } = await fetchHealthcareProfessionalsWithCount(filters)
                        return { rows: filteredSearchResults, totalCount }
                    }
                )
                if (request !== professionalListRequest) return
                await loadLinkedFacilityNames(page.rows)
                if (request !== professionalListRequest) return
                applyProfessionalPage(page.offset, page.rows, page.totalCount)
            } catch (error) {
                if (request !== professionalListRequest) return
                console.error(`Error fetching healthcare professionals: ${JSON.stringify(error)}`)
                listError.value = true
                healthcareProfessionalList.value = []
                totalHealthcareProfessionalsCount.value = 0
            } finally {
                if (request === professionalListRequest) {
                    isListLoading.value = false
                }
            }
        }

        function setOffset(newOffset: number) {
            currentOffset.value = newOffset
            return loadHealthcareProfessionalList()
        }

        // helper — create the relationship object to send to the API
        function createFacilityRelation(otherEntityId: string, currentFacilityIds: string[]): Relationship {
            return {
                otherEntityId,
                action: currentFacilityIds.includes(otherEntityId)
                    ? RelationshipAction.Delete
                    : RelationshipAction.Create
            }
        }

        async function updateHealthcareProfessional(): Promise<ServerResponse<HealthcareProfessional>> {
            const currentProfessionalData = healthcareProfessionalList.value.find(
                hp => hp.id === selectedHealthcareProfessionalId.value
            )
            ?? healthcareProfessionalsData.value.find(
                hp => hp.id === selectedHealthcareProfessionalId.value
            )
            ?? (selectedHealthcareProfessionalData.value?.id === selectedHealthcareProfessionalId.value
                ? selectedHealthcareProfessionalData.value
                : undefined)

            if (!currentProfessionalData) {
                console.error(useTranslation('healthcareProfessionalsErrors.noCurrentProfessionalDataFound'), `${selectedHealthcareProfessionalId.value}`)
                return {
                    data: {
                        additionalCredentials: [],
                        additionalInfoForPatients: '',
                        createdDate: '',
                        degrees: [],
                        facilityIds: [],
                        gender: Gender.Unknown,
                        id: '',
                        names: [],
                        specialties: [],
                        spokenLanguages: [],
                        updatedDate: ''
                    },
                    hasErrors: true
                }
            }

            const currentFacilityIds = currentProfessionalData.facilityIds ?? []
            const nextFacilityIds = healthcareProfessionalSectionFields.facilityIds ?? []
            const changedFacilityIds = Array.from(new Set([...currentFacilityIds, ...nextFacilityIds]))

            // Map changed facility IDs to relationship actions the API expects.
            const facilitiesRelationsToSelectedHealthcareProfessional: Relationship[]
                = changedFacilityIds
                    .filter(facilityId => currentFacilityIds.includes(facilityId) !== nextFacilityIds.includes(facilityId))
                    .map(facilityId => createFacilityRelation(facilityId, currentFacilityIds))

            const patch = healthcareProfessionalUpdatePatch(
                currentProfessionalData,
                healthcareProfessionalSectionFields,
                facilitiesRelationsToSelectedHealthcareProfessional
            )

            if (Object.keys(patch).length < 1) {
                unsavedChangesResetTick.value++
                return {
                    data: currentProfessionalData,
                    errors: [],
                    hasErrors: false
                }
            }

            const updatedProfessionalId = selectedHealthcareProfessionalId.value
            const updateInput: MutationUpdateHealthcareProfessionalArgs = {
                id: updatedProfessionalId,
                input: patch
            }

            const serverResponse = await graphQLClientRequestWithRetry<Mutation>(
                gqlClient.request.bind(gqlClient),
                updateHealthcareProfessionalGqlMutation,
                updateInput,
                { abortAfterMs: 15000 }
            )

            const responseData = serverResponse.data?.updateHealthcareProfessional

            if (!hasServerErrors(serverResponse) && responseData) {
                const index = healthcareProfessionalsData.value.findIndex(hp => hp.id === responseData.id)
                if (index !== -1) healthcareProfessionalsData.value[index] = responseData
                const selectedNow = selectedHealthcareProfessionalData.value
                const stillEditingUpdatedProfessional = selectedHealthcareProfessionalId.value === updatedProfessionalId
                  && (selectedNow === undefined || selectedNow.id === responseData.id)
                if (stillEditingUpdatedProfessional) {
                    selectedHealthcareProfessionalData.value = responseData
                    updateHealthcareProfessionalSectionFields(responseData)
                }
                await loadHealthcareProfessionalList()
            }
            if (!hasServerErrors(serverResponse) && selectedHealthcareProfessionalId.value === updatedProfessionalId) {
                unsavedChangesResetTick.value++
            }

            return {
                ...serverResponse,
                data: responseData
            }
        }

        async function createHealthcareProfessional():
        Promise<ServerResponse<Maybe<HealthcareProfessional>>> {
            const serverResponse: ServerResponse<Maybe<HealthcareProfessional>> = {
                data: null,
                errors: [],
                hasErrors: false
            }

            const createHealthcareProfessionalInput: MutationCreateHealthcareProfessionalArgs = {
                input: {
                    additionalInfoForPatients: createHealthcareProfessionalSectionFields.additionalInfoForPatients,
                    degrees: createHealthcareProfessionalSectionFields.degrees,
                    facilityIds: createHealthcareProfessionalSectionFields.facilityIds,
                    gender: createHealthcareProfessionalSectionFields.gender ?? Gender.Unknown,
                    names: createHealthcareProfessionalSectionFields.names,
                    specialties: createHealthcareProfessionalSectionFields.specialties,
                    spokenLanguages: createHealthcareProfessionalSectionFields.spokenLanguages
                }
            }
            const response = await graphQLClientRequestWithRetry<Mutation>(
                gqlClient.request.bind(gqlClient),
                createHealthcareProfessionalGqMutation,
                createHealthcareProfessionalInput,
                { abortAfterMs: 15000 }
            )

            serverResponse.data = response.data?.createHealthcareProfessional ?? null
            serverResponse.errors = response.errors ?? []
            serverResponse.hasErrors = response.hasErrors ?? !!serverResponse.errors.length

            return serverResponse
        }

        function resetCreateHealthcareProfessionalFields() {
            createHealthcareProfessionalSectionFields.additionalInfoForPatients = ''
            createHealthcareProfessionalSectionFields.degrees = []
            createHealthcareProfessionalSectionFields.facilityIds = []
            createHealthcareProfessionalSectionFields.gender = Gender.Unknown
            createHealthcareProfessionalSectionFields.names = []
            createHealthcareProfessionalSectionFields.specialties = []
            createHealthcareProfessionalSectionFields.spokenLanguages = defaultSpokenLanguages()
        }

        /**
         * Archives the selected professional with the moderator's reason, or brings them back.
         * Nothing is deleted, and the facility links stay.
         */
        async function setHealthcareProfessionalArchived(
            professionalId: string,
            archive: { reason: string } | null
        ): Promise<ServerResponse<HealthcareProfessional>> {
            const response = archive === null
                ? await graphQLClientRequestWithRetry<Mutation>(
                    gqlClient.request.bind(gqlClient),
                    unarchiveHealthcareProfessionalGqlMutation,
                    { id: professionalId },
                    { abortAfterMs: 15000 }
                )
                : await graphQLClientRequestWithRetry<Mutation>(
                    gqlClient.request.bind(gqlClient),
                    archiveHealthcareProfessionalGqlMutation,
                    { id: professionalId, reason: archive.reason },
                    { abortAfterMs: 15000 }
                )
            const saved = archive === null
                ? response.data?.unarchiveHealthcareProfessional
                : response.data?.archiveHealthcareProfessional
            const serverResponse: ServerResponse<HealthcareProfessional> = {
                ...response,
                data: saved as HealthcareProfessional
            }

            if (!hasServerErrors(response) && saved !== undefined && saved !== null) {
                if (selectedHealthcareProfessionalId.value === professionalId) {
                    selectedHealthcareProfessionalData.value = saved
                }
                // The picker cache keeps a copy too. Reselecting the professional must not bring back the old state.
                healthcareProfessionalsData.value = healthcareProfessionalsData.value.map(professional =>
                    (professional.id === professionalId ? saved : professional))
                await loadHealthcareProfessionalList()
            }

            return serverResponse
        }

        /**
         * Deletes the professional permanently, for a request to erase their data. Admins only; it cannot be
         * undone. On success the professional leaves the store and the list.
         */
        async function deleteHealthcareProfessional(professionalId: string): Promise<ServerResponse<boolean>> {
            const response = await graphQLClientRequestWithRetry<Mutation>(
                gqlClient.request.bind(gqlClient),
                deleteHealthcareProfessionalGqlMutation,
                { id: professionalId },
                { abortAfterMs: 15000 }
            )
            const deleted = response.data?.deleteHealthcareProfessional?.isSuccessful === true

            if (!hasServerErrors(response) && deleted) {
                if (selectedHealthcareProfessionalId.value === professionalId) {
                    selectedHealthcareProfessionalData.value = undefined
                }
                healthcareProfessionalsData.value = healthcareProfessionalsData.value
                    .filter(professional => professional.id !== professionalId)
                await loadHealthcareProfessionalList()
            }

            return { ...response, data: deleted }
        }

        function setArchiveFilter(value: ArchiveFilter) {
            archiveFilter.value = value
            currentOffset.value = 0
            return loadHealthcareProfessionalList()
        }

        // Japanese in the Japanese app, romaji in every other language. Every professional has
        // both names, so there is no fallback to the other one.
        const displayChosenLocaleForHealthcareProfessional = (
            healthcareProfessional: HealthcareProfessional | CreateHealthcareProfessionalInput
        ): LocalizedNameInput => {
            const locale = localeStore.activeLocale.code === Locale.JaJp ? Locale.JaJp : Locale.EnUs
            return healthcareProfessional.names.find(name => name.locale === locale)
              ?? { firstName: '', lastName: '', middleName: '', locale }
        }

        function setItemsPerPage(newLimit: number) {
            itemsPerPage.value = newLimit
        }

        function setListOrder(field: string) {
            listOrder.value = nextListOrder(listOrder.value, field)
            currentOffset.value = 0
            return loadHealthcareProfessionalList()
        }

        function setListSearchQuery(newQuery: string) {
            listSearchQuery.value = newQuery
            currentOffset.value = 0
            if (professionalSearchTimer) clearTimeout(professionalSearchTimer)
            isListSearchPending.value = true
            professionalSearchTimer = setTimeout(() => {
                professionalSearchTimer = undefined
                isListSearchPending.value = false
                loadHealthcareProfessionalList()
            }, SEARCH_DEBOUNCE_MS)
        }

        /** Takes the list state from the URL without loading. A pending search is dropped. */
        function restoreListState(state: ModerationListState) {
            if (professionalSearchTimer) {
                clearTimeout(professionalSearchTimer)
                professionalSearchTimer = undefined
            }
            isListSearchPending.value = false
            itemsPerPage.value = state.pageSize
            currentOffset.value = state.offset
            listSearchQuery.value = state.search
            listOrder.value = state.order
        }

        /** The review chip's choice: one review queue, or null for every professional. */
        const reviewQueue = computed<ProfessionalReviewQueue | null>(() => {
            if (licenseReviewFilter.value !== null) {
                return PROFESSIONAL_REVIEW_QUEUE.License
            }
            return nameReviewFilter.value === null ? null : PROFESSIONAL_REVIEW_QUEUE.Name
        })

        /** Shows one review queue, or every professional for null. Never both: that list was often empty. */
        function setReviewQueue(queue: ProfessionalReviewQueue | null) {
            licenseReviewFilter.value = queue === PROFESSIONAL_REVIEW_QUEUE.License ? LicenseReviewStatus.NeedsReview : null
            nameReviewFilter.value = queue === PROFESSIONAL_REVIEW_QUEUE.Name ? NameReviewStatus.NeedsReview : null
            currentOffset.value = 0
            return loadHealthcareProfessionalList()
        }

        return {
            getHealthcareProfessionals,
            searchHealthcareProfessionals,
            loadHealthcareProfessionalList,
            isListLoading,
            isListSearchPending,
            listError,
            restoreListState,
            healthcareProfessionalsData,
            filteredHealthcareProfessionalsData,
            listSearchQuery,
            listOrder,
            setListOrder,
            licenseReviewFilter,
            setListSearchQuery,
            reviewQueue,
            nameReviewFilter,
            setReviewQueue,
            updateHealthcareProfessional,
            selectedHealthcareProfessionalId,
            setHealthcareProfessionalArchived,
            deleteHealthcareProfessional,
            archiveFilter,
            setArchiveFilter,
            healthcareProfessionalSectionFields,
            unsavedChangesResetTick,
            markSectionFieldsSaved,
            displayChosenLocaleForHealthcareProfessional,
            setSelectedHealthcareProfessional,
            loadSelectedHealthcareProfessional,
            cancelSelectedHealthcareProfessionalLoad,
            linkedFacilityNames,
            selectedHealthcareProfessionalData,
            createHealthcareProfessional,
            createHealthcareProfessionalSectionFields,
            resetCreateHealthcareProfessionalFields,
            resetHealthcareProfessionalSectionFields,
            totalHealthcareProfessionalsCount,
            currentOffset,
            itemsPerPage,
            setOffset,
            hasNextPage,
            hasPrevPage,
            setItemsPerPage
        }
    }
)

const updateHealthcareProfessionalGqlMutation = gql`
mutation Mutation($id: ID!, $input: UpdateHealthcareProfessionalInput!) {
  updateHealthcareProfessional(id: $id, input: $input) {
    ${professionalSelection}
  }
}
`

const archiveHealthcareProfessionalGqlMutation = gql`
mutation Mutation($id: ID!, $reason: String!) {
  archiveHealthcareProfessional(id: $id, reason: $reason) {
    ${professionalSelection}
  }
}
`

const deleteHealthcareProfessionalGqlMutation = gql`
mutation Mutation($id: ID!) {
  deleteHealthcareProfessional(id: $id) {
    isSuccessful
  }
}
`

const unarchiveHealthcareProfessionalGqlMutation = gql`
mutation Mutation($id: ID!) {
  unarchiveHealthcareProfessional(id: $id) {
    ${professionalSelection}
  }
}
`

const createHealthcareProfessionalGqMutation = gql`
mutation Mutation($input: CreateHealthcareProfessionalInput!) {
  createHealthcareProfessional(input: $input) {
    ${professionalSelection}
  }
}
`
