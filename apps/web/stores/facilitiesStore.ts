import { defineStore } from 'pinia'
import { computed, ref, type Ref, reactive } from 'vue'
import { gql } from 'graphql-request'
import { fetchFacilitiesWithCount, fetchFacilityById } from '../utils/graphqlHelpers'
import { DIRECTORY_PICKER_LIMIT } from '../utils/moderationSearchUtils'
import { facilitySelection } from '@findadoc/web-base/utils/graphqlSelection'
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
    CreateFacilityInput,
    OpeningHours,
    PaymentOption,
    CareService,
    Locale
} from '@findadoc/graphql'
import { addedProfessionalIds } from '~/utils/facilityProfessionalLinks'
import { gqlClient, graphQLClientRequestWithRetry } from '@findadoc/web-base/utils/graphql'
import type { ServerResponse } from '@findadoc/web-base/typedefs/serverResponse'
import { arraysAreEqual } from '@findadoc/web-base/utils/arrayUtils'
import { FacilityFieldError, validateCreateFacility, validateUpdateFacility } from '~/utils/facilitiesUtils'
import { hasServerErrors } from '~/utils/moderationUtils'
import { toastModerationLoadError } from '~/utils/moderationListToast'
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
import {
    japaneseInsuranceChoice,
    japaneseInsuranceInput,
    type JapaneseInsuranceChoice
} from '@findadoc/web-base/utils/japaneseInsurance'
import { changedPaymentOptions, paymentOptionsInput } from '@findadoc/web-base/utils/paymentOptions'
import { changedCareServices } from '@findadoc/web-base/utils/careServices'
import { changedOpeningHours, openingHoursInput } from '@findadoc/web-base/utils/openingHours'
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

    // Payment types and brands. Empty is unknown.
    paymentOptions: PaymentOption[]

    // Opening hours and the bilingual visitor note. Empty is unknown.
    openingHours: OpeningHours[]
    additionalInfoEn: string
    additionalInfoJa: string
    // Languages the facility supports with no named professional. Empty is none listed.
    supportedLanguages: Locale[]
    // Services such as STI testing or PrEP. Empty is unknown.
    careServices: CareService[]
    // Unverified or confirmed. Confirmed needs a city, or an https website for an online facility.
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

/** An empty facility form. Create and edit hold the same fields, so one form component serves both. */
export function emptyFacilitySectionFields(): FacilitySectionFields {
    return {
        nameEn: '',
        nameJa: '',
        phone: '',
        website: '',
        email: '',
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
        japaneseInsurance: '',
        japaneseInsuranceSource: '',
        paymentOptions: [],
        openingHours: [],
        additionalInfoEn: '',
        additionalInfoJa: '',
        supportedLanguages: [],
        careServices: [],
        verificationStatus: FacilityVerificationStatus.Unverified,
        healthcareProfessionalIds: [],
        healthProfessionalsRelations: []
    }
}

function createFacilityLocation(fields: FacilitySectionFields): Partial<CreateFacilityInput> {
    // Online is opt-in: only sent when the moderator chose it. An online clinic has no address, pin, or city.
    if (fields.online) {
        return { online: true }
    }
    return {
        mapLatitude: coordinateOrZero(fields.mapLatitude),
        mapLongitude: coordinateOrZero(fields.mapLongitude),
        ...(fields.cityId ? { cityId: fields.cityId } : {})
    }
}

function createFacilityContact(fields: FacilitySectionFields): ContactInput {
    const contact: ContactInput = {
        email: fields.email,
        phone: fields.phone,
        website: fields.website
    }
    if (fields.online) {
        return contact
    }
    return {
        ...contact,
        googleMapsUrl: fields.googlemapsURL,
        address: {
            addressLine1En: fields.addressLine1En,
            addressLine1Ja: fields.addressLine1Ja,
            addressLine2En: fields.addressLine2En,
            addressLine2Ja: fields.addressLine2Ja,
            cityEn: fields.cityEn,
            cityJa: fields.cityJa,
            postalCode: fields.postalCode,
            prefectureEn: fields.prefectureEn,
            prefectureJa: fields.prefectureJa
        }
    }
}

/** Facts that stay unknown until the moderator answers them. Each is sent only when known. */
function createFacilityFacts(fields: FacilitySectionFields): Partial<CreateFacilityInput> {
    const additionalInfoEn = fields.additionalInfoEn.trim()
    const additionalInfoJa = fields.additionalInfoJa.trim()
    return {
        ...(fields.japaneseInsurance
            ? japaneseInsuranceInput(fields.japaneseInsurance, fields.japaneseInsuranceSource)
            : {}),
        ...(fields.paymentOptions.length ? { paymentOptions: paymentOptionsInput(fields.paymentOptions) } : {}),
        ...(fields.openingHours.length ? { openingHours: openingHoursInput(fields.openingHours) } : {}),
        // Both notes or neither. The API names the missing one.
        ...(additionalInfoEn || additionalInfoJa ? { additionalInfoEn, additionalInfoJa } : {}),
        ...(fields.supportedLanguages.length ? { supportedLanguages: [...fields.supportedLanguages] } : {}),
        ...(fields.careServices.length ? { careServices: [...fields.careServices] } : {})
    }
}

/** The create mutation input for a filled facility form. */
export function createFacilityInputFromFields(fields: FacilitySectionFields): CreateFacilityInput {
    return {
        nameEn: fields.nameEn,
        nameJa: fields.nameJa,
        contact: createFacilityContact(fields),
        healthcareProfessionalIds: addedProfessionalIds(fields.healthProfessionalsRelations),
        ...createFacilityFacts(fields),
        ...createFacilityLocation(fields)
    }
}

/** Changed opening hours and visitor note. The API takes the two notes together, so a change to either sends both. */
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

    const nextServices = changedCareServices(current.careServices, original.careServices)
    if (nextServices) {
        updatedFields.careServices = nextServices
    }

    const nextVerification = changedVerificationStatus(
        current.verificationStatus,
        { online: current.online === true, cityId: current.cityId },
        original
    )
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
    /** True from a search keystroke until its request starts. Until then the rows are for the old search. */
    const isListSearchPending: Ref<boolean> = ref(false)
    /** True when the latest list request failed. The table shows an error with Retry. */
    const listError: Ref<boolean> = ref(false)
    const hasNextPage = computed(() => currentOffset.value + itemsPerPage.value < totalFacilitiesCount.value)
    const hasPrevPage = computed(() => currentOffset.value > 0)
    // This reactive object is used to share data changes of the updated facility or submission across the components
    const facilitySectionFields = ref<FacilitySectionFields>(emptyFacilitySectionFields())
    const facilityUpdateInFlight = ref(false)

    // The create form holds the same fields as the edit form.
    const createFacilityFields = reactive<FacilitySectionFields>(emptyFacilitySectionFields())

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
        facilitySectionFields.value.careServices = [...(data.careServices ?? [])]
        facilitySectionFields.value.verificationStatus = facilityVerificationChoice(data.verificationStatus)
    }

    function resetFacilitySectionFields() {
        facilitySectionFields.value = emptyFacilitySectionFields()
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
                    const { filteredSearchResults, totalCount } = await fetchFacilitiesWithCount(filters)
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
        const CreateFacilityInput: MutationCreateFacilityArgs = {
            input: createFacilityInputFromFields(createFacilityFields)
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

        // Fields that read this stay locked until the refill from the response, so an edit made while
        // the request is in flight is not overwritten by the older answer.
        facilityUpdateInFlight.value = true
        try {
            return await sendFacilityUpdate(updateFacilityInput, sentRelations)
        } finally {
            facilityUpdateInFlight.value = false
        }
    }

    async function sendFacilityUpdate(
        updateFacilityInput: MutationUpdateFacilityArgs,
        sentRelations: FacilitySectionFields['healthProfessionalsRelations']
    ): Promise<ServerResponse<Facility>> {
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
        Object.assign(createFacilityFields, emptyFacilitySectionFields())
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
        isListSearchPending.value = true
        facilitySearchTimer = setTimeout(() => {
            facilitySearchTimer = undefined
            isListSearchPending.value = false
            loadFacilityList()
        }, SEARCH_DEBOUNCE_MS)
    }

    /** Takes the list state from the URL without loading. A pending search is dropped. */
    function restoreListState(state: ModerationListState) {
        if (facilitySearchTimer) {
            clearTimeout(facilitySearchTimer)
            facilitySearchTimer = undefined
        }
        isListSearchPending.value = false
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
        isListSearchPending,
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
        facilityUpdateInFlight,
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
