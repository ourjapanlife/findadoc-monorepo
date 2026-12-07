import { defineStore } from 'pinia'
import { computed, ref, type Ref, reactive } from 'vue'
import { gql } from 'graphql-request'
import { fetchFacilitiesWithCount, fetchFacilityById } from '../utils/graphqlHelpers'
import { DIRECTORY_PICKER_LIMIT } from '../utils/moderationSearchUtils'
import { facilitySelection } from '../utils/graphqlSelection'
import type {
    Facility,
    Mutation,
    MutationUpdateFacilityArgs,
    Relationship,
    FacilitySearchFilters,
    Contact,
    ContactInput,
    PhysicalAddress,
    PhysicalAddressInput,
    UpdateFacilityInput,
    MutationCreateFacilityArgs,
    OpeningHours,
    PaymentOption,
    Locale
} from '@findadoc/graphql'
import { gqlClient, graphQLClientRequestWithRetry } from '~/utils/graphql'
import type { ServerResponse } from '~/typedefs/serverResponse'
import { arraysAreEqual } from '~/utils/arrayUtils'
import { FacilityFieldError, validateCreateFacility, validateUpdateFacility } from '~/utils/facilitiesUtils'
import { hasServerErrors } from '~/utils/moderationUtils'
import { toastModerationLoadError } from '~/utils/moderationListToast'
import { usePersistentFilters } from '~/composables/usePersistentFilters'
import {
    DEFAULT_MODERATION_PAGE_SIZE,
    LIST_SEARCH_DEBOUNCE_MS,
    loadPageInRange,
    MODERATION_PAGE_SIZES,
    nextListOrder,
    orderByInput,
    type ListOrder
} from '~/utils/moderationTable'
import type { ModerationListState } from '~/utils/moderationListQuery'
import {
    japaneseInsuranceChoice,
    japaneseInsuranceInput,
    type JapaneseInsuranceChoice
} from '~/utils/japaneseInsurance'
import { changedPaymentOptions, paymentOptionsInput } from '~/utils/paymentOptions'
import { changedOpeningHours, openingHoursInput } from '~/utils/openingHours'
import { changedSupportedLanguages } from '~/utils/facilityLanguages'
import { ArchiveFilter, FacilityVerificationStatus } from '@findadoc/graphql'
import {
    changedVerificationStatus,
    facilityVerificationChoice,
    type FacilityVerificationChoice
} from '~/utils/facilityVerification'

export type FacilitySectionFields = {
    // contactFields
    nameEn: string
    nameJa: string
    phone: string
    website?: string
    email?: string

    // addressFields
    postalCode: string
    prefectureEn: string
    cityEn: string
    addressLine1En: string
    addressLine2En: string
    prefectureJa: string
    cityJa: string
    cityId: string
    addressLine1Ja: string
    addressLine2Ja: string

    // googleMapsFields
    googlemapsURL: string
    mapLatitude: string
    mapLongitude: string
    online: boolean

    // Japanese public health insurance. Empty is unknown.
    japaneseInsurance: JapaneseInsuranceChoice
    japaneseInsuranceSource: string

    // Payment types and brands (#20). Empty is unknown.
    paymentOptions: PaymentOption[]

    // Opening hours and the bilingual visitor note (#294). Empty is unknown.
    openingHours: OpeningHours[]
    additionalInfoEn: string
    additionalInfoJa: string
    // Languages the facility supports with no named professional (#21). Empty is none listed.
    supportedLanguages: Locale[]
    // Unverified or confirmed. Confirmed needs a city; without one the API keeps UNVERIFIED_LOCATION.
    verificationStatus: FacilityVerificationChoice

    healthcareProfessionalIds: string[]
    healthProfessionalsRelations: Relationship[]
}

function mapFacilityAddressToInput(address: PhysicalAddress): PhysicalAddressInput {
    return {
        postalCode: address.postalCode ?? '',
        prefectureEn: address.prefectureEn ?? '',
        cityEn: address.cityEn ?? '',
        addressLine1En: address.addressLine1En ?? '',
        addressLine2En: address.addressLine2En ?? '',
        prefectureJa: address.prefectureJa ?? '',
        cityJa: address.cityJa ?? '',
        addressLine1Ja: address.addressLine1Ja ?? '',
        addressLine2Ja: address.addressLine2Ja ?? ''
    }
}

function mapFacilityContactToInput(contact: Contact): ContactInput {
    return {
        phone: contact.phone ?? '',
        email: contact.email ?? '',
        website: contact.website ?? '',
        googleMapsUrl: contact.googleMapsUrl ?? '',
        ...(contact.address
            ? { address: mapFacilityAddressToInput(contact.address) }
            : { address: null })
    }
}

function coordinateOrZero(value: string): number {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : 0
}

/** Changed opening hours and visitor note (#294). The API takes the two notes together, so a change to either sends both. */
function changedVisitorInfo(current: FacilitySectionFields, original: Facility): Partial<UpdateFacilityInput> {
    const changes: Partial<UpdateFacilityInput> = {}
    const nextHours = changedOpeningHours(current.openingHours, original.openingHours)

    if (nextHours) {
        changes.openingHours = nextHours
    }
    if (current.additionalInfoEn.trim() !== (original.additionalInfoEn ?? '')
      || current.additionalInfoJa.trim() !== (original.additionalInfoJa ?? '')) {
        changes.additionalInfoEn = current.additionalInfoEn.trim()
        changes.additionalInfoJa = current.additionalInfoJa.trim()
    }

    return changes
}

export function getChangedFacilityFieldsForUpdate(
    current: FacilitySectionFields,
    original: Facility
): MutationUpdateFacilityArgs['input'] {
    const updatedFields: MutationUpdateFacilityArgs['input'] = {}
    const becomingOnline = current.online === true && original.online !== true

    if (current.nameEn !== original.nameEn) updatedFields.nameEn = current.nameEn
    if (current.nameJa !== original.nameJa) updatedFields.nameJa = current.nameJa
    // Online is opt-in: only include when the moderator changed the checkbox.
    if (current.online !== original.online) updatedFields.online = current.online === true

    if (current.healthProfessionalsRelations?.length) {
        updatedFields.healthcareProfessionalIds = current.healthProfessionalsRelations
    }

    const nextInsurance = japaneseInsuranceInput(current.japaneseInsurance, current.japaneseInsuranceSource)
    const previousInsurance = japaneseInsuranceInput(
        japaneseInsuranceChoice(original.japaneseInsurance),
        original.japaneseInsuranceSource ?? ''
    )
    if (nextInsurance.japaneseInsurance !== previousInsurance.japaneseInsurance
      || nextInsurance.japaneseInsuranceSource !== previousInsurance.japaneseInsuranceSource) {
        Object.assign(updatedFields, nextInsurance)
    }

    const nextPayment = changedPaymentOptions(current.paymentOptions, original.paymentOptions)
    if (nextPayment) {
        updatedFields.paymentOptions = nextPayment
    }

    Object.assign(updatedFields, changedVisitorInfo(current, original))

    const nextLanguages = changedSupportedLanguages(current.supportedLanguages, original.supportedLanguages)
    if (nextLanguages) {
        updatedFields.supportedLanguages = nextLanguages
    }

    const nextVerification = changedVerificationStatus(current.verificationStatus, current.cityId, original)
    if (nextVerification) {
        updatedFields.verificationStatus = nextVerification
    }

    const originalContactInput = mapFacilityContactToInput(original.contact as Contact)

    const requiredAddressKeys: (keyof PhysicalAddressInput)[] = [
        'postalCode', 'prefectureEn', 'cityEn', 'addressLine1En',
        'prefectureJa', 'cityJa', 'addressLine1Ja',
        'addressLine2En', 'addressLine2Ja'
    ]

    const updatedAddress: Partial<PhysicalAddressInput> = {}
    for (const key of requiredAddressKeys) {
        updatedAddress[key] = current[key] ?? ''
    }

    const phoneOrEmailChanged
        = current.phone !== originalContactInput.phone
          || current.email !== originalContactInput.email
          || current.website !== originalContactInput.website

    // When becoming online, the server clears city, map, and address. Still send
    // phone/email/website changes. Skip location fields entirely.
    if (becomingOnline) {
        if (phoneOrEmailChanged || current.phone.trim()) {
            updatedFields.contact = {
                phone: current.phone,
                ...(current.email !== originalContactInput.email ? { email: current.email } : {}),
                ...(current.website !== originalContactInput.website ? { website: current.website } : {})
            }
        }
        return updatedFields
    }

    const currentLatitude = parseFloat(current.mapLatitude)
    if (!isNaN(currentLatitude) && currentLatitude !== original.mapLatitude) {
        updatedFields.mapLatitude = currentLatitude
    }

    const currentLongitude = parseFloat(current.mapLongitude)
    if (!isNaN(currentLongitude) && currentLongitude !== original.mapLongitude) {
        updatedFields.mapLongitude = currentLongitude
    }

    const nextCityId = current.cityId.trim()
    const previousCityId = original.cityId ?? ''
    if (nextCityId !== previousCityId) {
        updatedFields.cityId = nextCityId || null
    }

    function isContactInfoPresent(contact: FacilitySectionFields): boolean {
        return (contact.phone ?? '') !== ''
          || (contact.email ?? '') !== ''
          || (contact.website ?? '') !== ''
          || (contact.googlemapsURL ?? '') !== ''
          || requiredAddressKeys.some(key => (contact[key] ?? '') !== '')
    }

    const contactChanged
        = phoneOrEmailChanged
          || current.googlemapsURL !== (originalContactInput.googleMapsUrl ?? '')
          || requiredAddressKeys.some(
              key => updatedAddress[key] !== (originalContactInput.address?.[key] ?? '')
          )

    if (contactChanged && isContactInfoPresent(current)) {
        const updatedContact: ContactInput = {
            phone: current.phone,
            googleMapsUrl: current.googlemapsURL || undefined,
            ...(current.online === true
                ? {}
                : { address: updatedAddress as PhysicalAddressInput })
        }

        if (current.email !== originalContactInput.email) {
            updatedContact.email = current.email
        }

        if (current.website !== originalContactInput.website) {
            updatedContact.website = current.website
        }

        updatedFields.contact = updatedContact
    }

    return updatedFields
}

export const useFacilitiesStore = defineStore('facilitiesStore', () => {
    const facilityData: Ref<Facility[]> = ref([])
    const selectedFacilityId: Ref<string> = ref('')
    const selectedFacilityData: Ref<Facility | undefined> = ref()
    // Used for store the total number of facility found by the current search query.
    const totalFacilitiesCount: Ref<number> = ref(0)
    // Used for store the starting index (offset) for the current page of results.
    // The page lives in the URL (?page=), not in storage. The dashboard restores it from there.
    const currentOffset: Ref<number> = ref(0)
    const itemsPerPage = usePersistentFilters(
        'facilities',
        'pageSize',
        DEFAULT_MODERATION_PAGE_SIZE,
        MODERATION_PAGE_SIZES
    )
    const listSearchQuery = ref('')
    // Archived facilities are hidden from the public. ACTIVE is the default list.
    const archiveFilter = ref<ArchiveFilter>(ArchiveFilter.Active)
    const listOrder: Ref<ListOrder | null> = ref(null)
    const facilityList: Ref<Facility[]> = ref([])
    const filteredFacilityData = computed(() => facilityList.value)
    let facilitySearchTimer: ReturnType<typeof setTimeout> | undefined
    let facilityListRequest = 0
    /** True while the latest list request is in flight, so the table shows skeleton rows instead of "no results". */
    const isListLoading: Ref<boolean> = ref(false)
    /** True when the latest list request failed. The table shows an error with Retry. */
    const listError: Ref<boolean> = ref(false)
    const hasNextPage = computed(() => currentOffset.value + itemsPerPage.value < totalFacilitiesCount.value)
    const hasPrevPage = computed(() => currentOffset.value > 0)
    // This reactive object is used to share data changes of the updated facility or submission across the components
    const facilitySectionFields = ref<FacilitySectionFields>({
        // contactFields
        nameEn: '',
        nameJa: '',
        phone: '',
        website: '' as string | undefined,
        email: '' as string | undefined,
        // addressesFields
        postalCode: '',
        prefectureEn: '',
        cityEn: '',
        addressLine1En: '',
        addressLine2En: '',
        prefectureJa: '',
        cityJa: '',
        cityId: '',
        addressLine1Ja: '',
        addressLine2Ja: '',
        // googleMapsFields
        googlemapsURL: '',
        mapLatitude: '',
        mapLongitude: '',
        online: false,
        japaneseInsurance: '' as JapaneseInsuranceChoice,
        japaneseInsuranceSource: '',
        paymentOptions: [] as PaymentOption[],
        openingHours: [] as OpeningHours[],
        additionalInfoEn: '',
        additionalInfoJa: '',
        supportedLanguages: [] as Locale[],
        verificationStatus: FacilityVerificationStatus.Unverified as FacilityVerificationChoice,
        healthcareProfessionalIds: [] as string[],
        healthProfessionalsRelations: [] as Relationship[]
    })

    const createFacilityFields = reactive({
        nameEn: '',
        nameJa: '',
        contact: {
            address: {
                postalCode: '',
                prefectureEn: '',
                cityEn: '',
                addressLine1En: '',
                addressLine2En: '',
                prefectureJa: '',
                cityJa: '',
                addressLine1Ja: '',
                addressLine2Ja: ''
            },
            email: '' as string | undefined,
            googleMapsUrl: '',
            phone: '',
            website: '' as string | undefined
        },
        mapLatitude: '',
        mapLongitude: '',
        healthcareProfessionalIds: [] as string[],
        cityId: '',
        online: false,
        // Unknown until the moderator chooses an answer (#18). Private-only clinics exist.
        japaneseInsurance: '' as JapaneseInsuranceChoice,
        japaneseInsuranceSource: '',
        // Unknown until the moderator checks a payment type (#20).
        paymentOptions: [] as PaymentOption[],
        // Unknown until the moderator enters hours or a note (#294).
        openingHours: [] as OpeningHours[],
        additionalInfoEn: '',
        additionalInfoJa: '',
        // Languages the facility supports with no named professional (#21).
        supportedLanguages: [] as Locale[]
    })

    /** Bumped when the section fields match what is saved, after a load or an Update, so its unsaved-changes check resets. */
    const unsavedChangesResetTick: Ref<number> = ref(0)

    /** Marks the facility section fields as matching the saved record. */
    function markSectionFieldsSaved() {
        unsavedChangesResetTick.value++
    }

    function setSelectedFacilityData(facilityId: string) {
        selectedFacilityId.value = facilityId
        selectedFacilityData.value = facilityList.value.find(
            (facility: Facility) => facility.id === facilityId
        ) ?? facilityData.value.find(
            (facility: Facility) => facility.id === facilityId
        )
    }

    // Counts loadSelectedFacility calls, so a slow answer for an older id is dropped.
    let selectedFacilityLoads = 0

    /** Drops a load still in flight, so it cannot select a facility on the screen opened next. */
    function cancelSelectedFacilityLoad() {
        selectedFacilityLoads++
    }

    /**
     * Selects the facility an edit form shows. The list in memory holds one page, so after a
     * reload or a shared link the facility is fetched by id instead of opening an empty form.
     * Returns undefined when it does not exist, the request failed, or a newer load started.
     */
    async function loadSelectedFacility(facilityId: string): Promise<Facility | undefined> {
        const load = ++selectedFacilityLoads
        setSelectedFacilityData(facilityId)
        if (selectedFacilityData.value !== undefined) {
            return selectedFacilityData.value
        }
        let loaded: Facility | undefined
        try {
            loaded = await fetchFacilityById(facilityId)
        } catch (error) {
            console.error(`Error fetching facility: ${JSON.stringify(error)}`)
        }
        if (load !== selectedFacilityLoads) {
            return undefined
        }
        // eslint-disable-next-line require-atomic-updates -- the load counter above drops a stale answer
        selectedFacilityData.value = loaded
        return loaded
    }

    // eslint-disable-next-line complexity
    function initializeFacilitySectionValues(data: Facility | undefined) {
        if (!data) return

        facilitySectionFields.value.nameEn = data.nameEn
        facilitySectionFields.value.nameJa = data.nameJa
        facilitySectionFields.value.phone = data?.contact?.phone ?? ''
        facilitySectionFields.value.email = data?.contact?.email || undefined
        facilitySectionFields.value.website = data?.contact?.website || undefined

        facilitySectionFields.value.postalCode = data.contact?.address?.postalCode ?? ''
        facilitySectionFields.value.prefectureEn = data.contact?.address?.prefectureEn ?? ''
        facilitySectionFields.value.cityEn = data.contact?.address?.cityEn ?? ''
        facilitySectionFields.value.addressLine1En = data.contact?.address?.addressLine1En ?? ''
        facilitySectionFields.value.addressLine2En = data.contact?.address?.addressLine2En ?? ''
        facilitySectionFields.value.prefectureJa = data.contact?.address?.prefectureJa ?? ''
        facilitySectionFields.value.cityJa = data.contact?.address?.cityJa ?? ''
        facilitySectionFields.value.cityId = data.cityId ?? ''
        facilitySectionFields.value.addressLine1Ja = data.contact?.address?.addressLine1Ja ?? ''
        facilitySectionFields.value.addressLine2Ja = data.contact?.address?.addressLine2Ja ?? ''
        facilitySectionFields.value.googlemapsURL = data.contact?.googleMapsUrl ?? ''

        facilitySectionFields.value.healthcareProfessionalIds = data.healthcareProfessionalIds ?? []
        facilitySectionFields.value.mapLatitude = data.mapLatitude?.toString() ?? ''
        facilitySectionFields.value.mapLongitude = data.mapLongitude?.toString() ?? ''
        facilitySectionFields.value.online = data.online === true
        facilitySectionFields.value.japaneseInsurance = japaneseInsuranceChoice(data.japaneseInsurance)
        facilitySectionFields.value.japaneseInsuranceSource = data.japaneseInsuranceSource ?? ''
        facilitySectionFields.value.paymentOptions = paymentOptionsInput(data.paymentOptions ?? [])
        facilitySectionFields.value.openingHours = openingHoursInput(data.openingHours ?? [])
        facilitySectionFields.value.additionalInfoEn = data.additionalInfoEn ?? ''
        facilitySectionFields.value.additionalInfoJa = data.additionalInfoJa ?? ''
        facilitySectionFields.value.supportedLanguages = [...(data.supportedLanguages ?? [])]
        facilitySectionFields.value.verificationStatus = facilityVerificationChoice(data.verificationStatus)
    }

    function resetFacilitySectionFields() {
        facilitySectionFields.value = {
            nameEn: '',
            nameJa: '',
            phone: '',
            website: '' as string | undefined,
            email: '' as string | undefined,
            postalCode: '',
            prefectureEn: '',
            cityEn: '',
            addressLine1En: '',
            addressLine2En: '',
            prefectureJa: '',
            cityJa: '',
            cityId: '',
            addressLine1Ja: '',
            addressLine2Ja: '',
            googlemapsURL: '',
            mapLatitude: '',
            mapLongitude: '',
            online: false,
            japaneseInsurance: '' as JapaneseInsuranceChoice,
            japaneseInsuranceSource: '',
            paymentOptions: [] as PaymentOption[],
            openingHours: [] as OpeningHours[],
            additionalInfoEn: '',
            additionalInfoJa: '',
            supportedLanguages: [] as Locale[],
            verificationStatus: FacilityVerificationStatus.Unverified as FacilityVerificationChoice,
            healthcareProfessionalIds: [] as string[],
            healthProfessionalsRelations: [] as Relationship[]
        }
    }

    async function searchFacilities(query: string): Promise<Facility[]> {
        const trimmed = query.trim()
        const filters: FacilitySearchFilters = {
            offset: 0,
            limit: DIRECTORY_PICKER_LIMIT,
            ...(trimmed ? { query: trimmed } : {})
        }
        const { filteredSearchResults } = await fetchFacilitiesWithCount(filters)
        return filteredSearchResults
    }

    async function getFacilities() {
        try {
            facilityData.value = await searchFacilities('')
        } catch (error) {
            console.error(`Error fetching facilities: ${JSON.stringify(error)}`)
            toastModerationLoadError('moderationListErrors.facilities')
            facilityData.value = []
        }
    }

    function applyFacilityPage(offset: number, rows: Facility[], totalCount: number) {
        currentOffset.value = offset
        facilityList.value = rows
        totalFacilitiesCount.value = totalCount
    }

    async function loadFacilityList() {
        const request = ++facilityListRequest
        isListLoading.value = true
        listError.value = false
        const query = listSearchQuery.value.trim()
        const orderBy = orderByInput(listOrder.value)
        try {
            const page = await loadPageInRange(
                currentOffset.value,
                itemsPerPage.value,
                async offset => {
                    const filters: FacilitySearchFilters = {
                        offset,
                        limit: itemsPerPage.value,
                        archive: archiveFilter.value,
                        ...(query ? { query } : {}),
                        ...(orderBy === null ? {} : { orderBy })
                    }
                    const { filteredSearchResults, totalCount, failed } = await fetchFacilitiesWithCount(filters)
                    if (failed) {
                        throw new Error('The facility list request failed.')
                    }
                    return { rows: filteredSearchResults, totalCount }
                }
            )
            if (request !== facilityListRequest) return
            applyFacilityPage(page.offset, page.rows, page.totalCount)
        } catch (error) {
            if (request !== facilityListRequest) return
            console.error(`Error fetching facilities: ${JSON.stringify(error)}`)
            listError.value = true
            facilityList.value = []
            totalFacilitiesCount.value = 0
        } finally {
            if (request === facilityListRequest) {
                isListLoading.value = false
            }
        }
    }

    function setOffset(newOffset: number) {
        currentOffset.value = newOffset
        return loadFacilityList()
    }

    async function createFacility(): Promise<ServerResponse<Facility>> {
        const isOnline = createFacilityFields.online === true
        const { prefectureEn, prefectureJa } = createFacilityFields.contact.address

        const CreateFacilityInput: MutationCreateFacilityArgs = {
            input: {
                nameEn: createFacilityFields.nameEn,
                nameJa: createFacilityFields.nameJa,
                contact: {
                    email: createFacilityFields.contact.email,
                    phone: createFacilityFields.contact.phone,
                    website: createFacilityFields.contact.website,
                    ...(isOnline
                        ? {}
                        : {
                            googleMapsUrl: createFacilityFields.contact.googleMapsUrl,
                            address: {
                                addressLine1En: createFacilityFields.contact.address.addressLine1En,
                                addressLine1Ja: createFacilityFields.contact.address.addressLine1Ja,
                                addressLine2En: createFacilityFields.contact.address.addressLine2En,
                                addressLine2Ja: createFacilityFields.contact.address.addressLine2Ja,
                                cityEn: createFacilityFields.contact.address.cityEn,
                                cityJa: createFacilityFields.contact.address.cityJa,
                                postalCode: createFacilityFields.contact.address.postalCode,
                                prefectureEn,
                                prefectureJa
                            }
                        })
                },
                healthcareProfessionalIds: createFacilityFields.healthcareProfessionalIds,
                // Sent only when the moderator chose an answer. Otherwise the clinic stays unknown.
                ...(createFacilityFields.japaneseInsurance
                    ? japaneseInsuranceInput(createFacilityFields.japaneseInsurance, createFacilityFields.japaneseInsuranceSource)
                    : {}),
                // Sent only when known. An empty list stays unknown.
                ...(createFacilityFields.paymentOptions.length
                    ? { paymentOptions: paymentOptionsInput(createFacilityFields.paymentOptions) }
                    : {}),
                ...(createFacilityFields.openingHours.length
                    ? { openingHours: openingHoursInput(createFacilityFields.openingHours) }
                    : {}),
                // Both notes or neither (#294). The API names the missing one.
                ...(createFacilityFields.additionalInfoEn.trim() || createFacilityFields.additionalInfoJa.trim()
                    ? {
                        additionalInfoEn: createFacilityFields.additionalInfoEn.trim(),
                        additionalInfoJa: createFacilityFields.additionalInfoJa.trim()
                    }
                    : {}),
                ...(createFacilityFields.supportedLanguages.length
                    ? { supportedLanguages: [...createFacilityFields.supportedLanguages] }
                    : {}),
                // Online is opt-in: only send when the moderator checked it.
                ...(isOnline ? { online: true } : {}),
                ...(isOnline
                    ? {}
                    : {
                        mapLatitude: coordinateOrZero(createFacilityFields.mapLatitude),
                        mapLongitude: coordinateOrZero(createFacilityFields.mapLongitude),
                        ...(createFacilityFields.cityId ? { cityId: createFacilityFields.cityId } : {})
                    })
            }
        }

        /**
         * Validation on the client-side
         * (to prevent sending the data to the backend even though the prefecture names are mismatched)
         */
        const validation = validateCreateFacility(CreateFacilityInput.input)
        if (!validation.valid) {
            throw new FacilityFieldError(validation.errors)
        }

        const serverResponse = await graphQLClientRequestWithRetry<Mutation>(
            gqlClient.request.bind(gqlClient),
            createFacilityGqlMutation,
            CreateFacilityInput,
            { abortAfterMs: 15000 }
        )

        const responseData = serverResponse.data?.createFacility

        if (!hasServerErrors(serverResponse) && responseData) {
            await Promise.all([getFacilities(), loadFacilityList()])
            selectedFacilityData.value = responseData
            initializeFacilitySectionValues(responseData)
        }
        const mappedResponse: ServerResponse<Facility> = {
            ...serverResponse,
            data: responseData
        }

        return mappedResponse
    }

    async function updateFacility(): Promise<ServerResponse<Facility>> {
        const updatedFields = getChangedFacilityFieldsForUpdate(
            facilitySectionFields.value,
            selectedFacilityData.value!
        )

        /**
         * Validation on the client-side
         */
        const validation = validateUpdateFacility(
            facilitySectionFields.value,
            updatedFields as UpdateFacilityInput
        )

        if (!validation.valid) {
            throw new FacilityFieldError(validation.errors)
        }

        // Snapshot what this request sends so edits made while it is in flight are kept
        const sentRelations = [...facilitySectionFields.value.healthProfessionalsRelations]

        const updateFacilityInput: MutationUpdateFacilityArgs = {
            id: selectedFacilityId.value,
            input: updatedFields
        }

        const serverResponse = await graphQLClientRequestWithRetry<Mutation>(
            gqlClient.request.bind(gqlClient),
            updateExistingFacilityGqlMutation,
            updateFacilityInput,
            { abortAfterMs: 15000 }
        )

        const responseData = serverResponse.data?.updateFacility

        if (!hasServerErrors(serverResponse) && responseData) {
            await Promise.all([getFacilities(), loadFacilityList()])

            selectedFacilityData.value = {
                ...selectedFacilityData.value,
                ...responseData
            }
            initializeFacilitySectionValues(responseData)
            // This block prevents a race condition: clear the array only if relations haven't changed while awaiting response
            if (arraysAreEqual(facilitySectionFields.value.healthProfessionalsRelations, sentRelations)) {
                facilitySectionFields.value.healthProfessionalsRelations = []
            }
        }
        // Clear moderation unsaved-changes guard whenever the mutation did not return GraphQL errors (even if data is null).
        if (!hasServerErrors(serverResponse)) {
            unsavedChangesResetTick.value++
        }

        const mappedResponse: ServerResponse<Facility> = {
            ...serverResponse,
            data: responseData
        }

        return mappedResponse
    }

    function resetCreateFacilityFields() {
        createFacilityFields.nameEn = ''
        createFacilityFields.nameJa = ''
        createFacilityFields.contact = {
            address: {
                addressLine1En: '',
                addressLine1Ja: '',
                addressLine2En: '',
                addressLine2Ja: '',
                postalCode: '',
                prefectureEn: '',
                prefectureJa: '',
                cityEn: '',
                cityJa: ''
            },
            email: '',
            googleMapsUrl: '',
            phone: '',
            website: ''
        }
        createFacilityFields.mapLatitude = ''
        createFacilityFields.mapLongitude = ''
        createFacilityFields.healthcareProfessionalIds = []
        createFacilityFields.cityId = ''
        createFacilityFields.online = false
        createFacilityFields.japaneseInsurance = ''
        createFacilityFields.japaneseInsuranceSource = ''
        createFacilityFields.paymentOptions = []
        createFacilityFields.openingHours = []
        createFacilityFields.additionalInfoEn = ''
        createFacilityFields.additionalInfoJa = ''
        createFacilityFields.supportedLanguages = []
    }

    /**
     * Runs an archive or hide mutation and keeps the edit screen, the picker cache, and the list
     * in step with the saved facility. Archive and hide share this so a fix lands in both.
     */
    async function saveFacilityVisibility(
        facilityId: string,
        mutation: string,
        variables: Record<string, string>,
        resultField: 'archiveFacility' | 'unarchiveFacility' | 'hideFacility' | 'unhideFacility'
    ): Promise<ServerResponse<Facility>> {
        const response = await graphQLClientRequestWithRetry<Mutation>(
            gqlClient.request.bind(gqlClient),
            mutation,
            { id: facilityId, ...variables },
            { abortAfterMs: 15000 }
        )
        const saved = response.data?.[resultField]
        const serverResponse: ServerResponse<Facility> = {
            ...response,
            data: saved as Facility
        }

        if (!hasServerErrors(response) && saved !== undefined && saved !== null) {
            if (selectedFacilityId.value === facilityId) {
                selectedFacilityData.value = saved
            }
            // The picker cache keeps a copy too. Reselecting the facility must not bring back the old state.
            facilityData.value = facilityData.value.map(facility => (facility.id === facilityId ? saved : facility))
            await loadFacilityList()
        }

        return serverResponse
    }

    /**
     * Archives the selected facility with the moderator's reason, or brings it back.
     * Nothing is deleted. On success the edit screen shows the saved archive state.
     */
    function setFacilityArchived(facilityId: string, archive: { reason: string } | null) {
        return archive === null
            ? saveFacilityVisibility(facilityId, unarchiveFacilityGqlMutation, {}, 'unarchiveFacility')
            : saveFacilityVisibility(facilityId, archiveFacilityGqlMutation, { reason: archive.reason }, 'archiveFacility')
    }

    /**
     * Hides the selected facility from the public directory with the moderator's reason, or lists
     * it again. A hidden facility still takes bookings.
     */
    function setFacilityHidden(facilityId: string, hide: { reason: string } | null) {
        return hide === null
            ? saveFacilityVisibility(facilityId, unhideFacilityGqlMutation, {}, 'unhideFacility')
            : saveFacilityVisibility(facilityId, hideFacilityGqlMutation, { reason: hide.reason }, 'hideFacility')
    }

    function setArchiveFilter(value: ArchiveFilter) {
        archiveFilter.value = value
        currentOffset.value = 0
        return loadFacilityList()
    }

    function setItemsPerPage(newLimit: number) {
        itemsPerPage.value = newLimit
    }

    function setListOrder(field: string) {
        listOrder.value = nextListOrder(listOrder.value, field)
        currentOffset.value = 0
        return loadFacilityList()
    }

    function setListSearchQuery(newQuery: string) {
        listSearchQuery.value = newQuery
        currentOffset.value = 0
        if (facilitySearchTimer) clearTimeout(facilitySearchTimer)
        facilitySearchTimer = setTimeout(() => {
            facilitySearchTimer = undefined
            loadFacilityList()
        }, LIST_SEARCH_DEBOUNCE_MS)
    }

    /** Takes the list state from the URL without loading. A pending search is dropped. */
    function restoreListState(state: ModerationListState) {
        if (facilitySearchTimer) {
            clearTimeout(facilitySearchTimer)
            facilitySearchTimer = undefined
        }
        itemsPerPage.value = state.pageSize
        currentOffset.value = state.offset
        listSearchQuery.value = state.search
        listOrder.value = state.order
    }

    return {
        getFacilities,
        searchFacilities,
        loadFacilityList,
        isListLoading,
        listError,
        restoreListState,
        createFacility,
        createFacilityFields,
        facilityData,
        filteredFacilityData,
        listSearchQuery,
        listOrder,
        setListOrder,
        setListSearchQuery,
        totalFacilitiesCount,
        updateFacility,
        facilitySectionFields,
        unsavedChangesResetTick,
        markSectionFieldsSaved,
        selectedFacilityId,
        setFacilityArchived,
        setFacilityHidden,
        archiveFilter,
        setArchiveFilter,
        selectedFacilityData,
        setSelectedFacilityData,
        loadSelectedFacility,
        cancelSelectedFacilityLoad,
        initializeFacilitySectionValues,
        resetFacilitySectionFields,
        resetCreateFacilityFields,
        currentOffset,
        itemsPerPage,
        setOffset,
        hasNextPage,
        hasPrevPage,
        setItemsPerPage
    }
})

const updateExistingFacilityGqlMutation = gql`
    mutation Mutation($id: ID!, $input: UpdateFacilityInput!) {
        updateFacility(id: $id, input: $input) {
            ${facilitySelection}
        }
    }
`

const archiveFacilityGqlMutation = gql`
    mutation Mutation($id: ID!, $reason: String!) {
        archiveFacility(id: $id, reason: $reason) {
            ${facilitySelection}
        }
    }
`

const unarchiveFacilityGqlMutation = gql`
    mutation Mutation($id: ID!) {
        unarchiveFacility(id: $id) {
            ${facilitySelection}
        }
    }
`
const hideFacilityGqlMutation = gql`
    mutation Mutation($id: ID!, $reason: String!) {
        hideFacility(id: $id, reason: $reason) {
            ${facilitySelection}
        }
    }
`

const unhideFacilityGqlMutation = gql`
    mutation Mutation($id: ID!) {
        unhideFacility(id: $id) {
            ${facilitySelection}
        }
    }
`

const createFacilityGqlMutation = gql`
    mutation Mutation($input: CreateFacilityInput!) {
        createFacility(input: $input) {
            ${facilitySelection}
        }
    }
`
