import { GraphQLError, GraphQLResolveInfo } from 'graphql'
import {
    withAnyScope,
    withAuthenticatedUser,
    withScope,
    UserContext,
    Scope,
    getEffectiveScopes,
    canReadModeratorNotes,
    canReadArchivedFacilities,
    canReadArchivedProfessionals,
    holdsScope
} from './auth.js'
import { bookingAccessForContext, userWithFacilityRoles, withClinicScope } from './booking/facilityRoles.js'
import { allowBookingCall, type BookingBudget } from './booking/rateLimits.js'
import { assertBookingRegion, isBookingAvailableIn } from './booking/region.js'
import * as facilityService from './services/facilityService.js'
import * as healthcareProfessionalService from './services/healthcareProfessionalService.js'
import * as gqlType from '@findadoc/graphql'
import * as submissionService from './services/submissionService.js'
import * as facilityCorrectionService from './services/facilityCorrectionService.js'
import * as userService from './services/userService.js'
import * as cityService from './services/cityService.js'
import * as directoryCoverageService from './services/directoryCoverageService.js'
import * as citySuggestionService from './services/citySuggestionService.js'
import * as mapsPlacePreviewService from './services/mapsPlacePreviewService.js'
import * as facilityPlaceService from './services/facilityPlaceService.js'
import * as clinicSiteService from './services/clinicSiteService.js'
import * as bookingService from './services/bookingService.js'
import * as bookingSmsCodeService from './services/bookingSmsCodeService.js'
import * as availabilityService from './services/availabilityService.js'
import * as staffBookingService from './services/staffBookingService.js'
import * as bookingExportService from './services/bookingExportService.js'
import * as appointmentService from './services/appointmentService.js'
import * as clinicAccessService from './services/clinicAccessService.js'
import * as interpreterService from './services/interpreterService.js'
import * as paymentSettingsService from './services/paymentSettingsService.js'
import * as taxonomyService from './services/taxonomyService.js'
import * as archiveService from './services/archiveService.js'
import * as professionalDeletionService from './services/professionalDeletionService.js'
import * as facilityVisibilityService from './services/facilityVisibilityService.js'
import * as claimService from './listing/claimService.js'
import * as listingService from './listing/listingService.js'
import * as professionalService from './listing/professionalService.js'
import * as changeRequests from './listing/changeRequests.js'
import { listingAccessForContext } from './listing/access.js'
import { envVariables } from '../utils/environmentVariables.js'
import { ErrorCode, Result } from './result.js'
import { logger } from './logger.js'
import { PUBLISHED_LOCALES } from './languages/publishedLocales.js'
import { facilityListMaxLimit } from '../utils/requestedFields.js'
import type { ApiContext } from './loaders.js'
import type { FacilityParent, ProfessionalParent } from './typeDefs/resolverParents.js'

// Each pair is the every-clinic scope an admin holds, then the own-clinic scope that
// FacilityOwner or FacilityStaff gets from clinic_memberships. The service checks which clinic.
// Bookings, appointments, uploads, calendar, and settings take own-clinic scopes only, so
// only a member reaches them. An admin sets up clinic accounts: the clinic, its
// settings summary, its members, and the paid add-ons (interpretation, SMS). Services still check the facility.
const CLINIC_READ_SCOPES = [Scope['read:own_clinic_bookings']]
const CLINIC_SETUP_READ_SCOPES = [Scope['write:clinic_memberships'], Scope['read:own_clinic_bookings']]
const CLINIC_AVAILABILITY_SCOPES = [Scope['write:own_clinic_availability']]
const CLINIC_STATUS_SCOPES = [Scope['write:own_clinic_bookings']]
const CLINIC_MEMBER_SCOPES = [Scope['write:clinic_memberships'], Scope['write:own_clinic_memberships']]
const CLINIC_SETTINGS_SCOPES = [Scope['write:own_clinic_settings']]
const CLINIC_ADD_ON_SCOPES = [Scope['write:clinic_memberships']]

const resolvers = {
    Query: {
        // Listing claims, managed listings, and doctor profiles (docs/listing-claims.md). A
        // signed-in session is enough: each service checks the claim, clinic, or profile itself.
        myListingClaims: withAuthenticatedUser(async (
            _parent: unknown,
            _args: unknown,
            context: UserContext
        ): Promise<gqlType.ListingClaim[]> =>
            claimService.listMyListingClaims(await listingAccessForContext(context))),
        myListings: withAuthenticatedUser(async (
            _parent: unknown,
            _args: unknown,
            context: UserContext
        ): Promise<gqlType.ManagedListing[]> =>
            listingService.listMyListings(await listingAccessForContext(context))),
        managedListing: withAuthenticatedUser(async (
            _parent: unknown,
            args: { facilityId: string },
            context: UserContext
        ): Promise<gqlType.ManagedListing | null> =>
            listingService.getManagedListing(args.facilityId, await listingAccessForContext(context))),
        myProfessionalProfile: withAuthenticatedUser(async (
            _parent: unknown,
            _args: unknown,
            context: UserContext
        ): Promise<gqlType.MyProfessionalProfile | null> =>
            professionalService.getMyProfessionalProfile(await listingAccessForContext(context))),
        listingClaims: withScope(Scope['write:listing_claims'], (
            _parent: unknown,
            args: { status: gqlType.ListingClaimStatus }
        ): Promise<gqlType.ListingClaimReview[]> => claimService.listListingClaims(args.status)),
        listingClaimReview: withScope(Scope['write:listing_claims'], (
            _parent: unknown,
            args: { claimId: string }
        ): Promise<gqlType.ListingClaimReview | null> => claimService.getListingClaimReview(args.claimId)),
        listingClaimDocumentUrl: withScope(Scope['write:listing_claims'], (
            _parent: unknown,
            args: { claimId: string }
        ): Promise<string | null> => claimService.listingClaimDocumentUrl(args.claimId, apiBaseUrl())),
        listingChangeRequests: withScope(Scope['write:listing_claims'], (
            _parent: unknown,
            args: { status: gqlType.ListingChangeRequestStatus }
        ): Promise<gqlType.ListingChangeRequest[]> => changeRequests.listChangeRequests(args.status)),
        professionalLicenseChecks: withScope(Scope['write:listing_claims'], (): Promise<gqlType.ProfessionalLicenseCheck[]> =>
            professionalService.listProfessionalLicenseChecks()),
        // Roles include FacilityOwner and FacilityStaff derived from clinic_memberships.
        currentUserAccess: async (_parent: unknown, _args: unknown, context: UserContext)
        : Promise<gqlType.CurrentUserAccess> => {
            const user = await userWithFacilityRoles(context)
            const jwtScopes = user.scope?.split(/\s+/).filter(Boolean) ?? []
            const roles = (user.roles ?? []).map(r => String(r))
            return {
                roles,
                jwtScopes,
                effectiveScopes: getEffectiveScopes(user)
            }
        },
        clinicSite: withScope(Scope['read:facilities'], async (_parent: unknown, args: { slug: string })
        : Promise<gqlType.ClinicSite | null> => clinicSiteService.getClinicSiteBySlug(args.slug)),
        clinicSites: withScope(Scope['read:facilities'], async ()
        : Promise<gqlType.ClinicSiteSummary[]> => clinicSiteService.listPublicClinicSites()),
        // Intake and open slots are public. Staff list and the calendar require a signed-in session.
        bookingForm: withScope(Scope['create:bookings'], async (
            _parent: unknown,
            args: { clinicSiteId: string, formId?: string | null }
        ): Promise<gqlType.BookingForm | null> => bookingService.getBookingForm(args.clinicSiteId, args.formId)),
        availableBookingStarts: withScope(Scope['create:bookings'], async (
            _parent: unknown,
            args: {
                clinicSiteId: string
                from: string
                to: string
                durationMinutes?: number | null
                practitionerId?: string | null
                spokenLanguages?: gqlType.Locale[] | null
            }
        ): Promise<string[]> => bookingService.getAvailableBookingStarts(
            args.clinicSiteId,
            args.from,
            args.to,
            args.durationMinutes,
            args.practitionerId,
            args.spokenLanguages
        )),
        // The Book page asks first, so the server decides whether to show the form.
        bookingAvailable: withScope(Scope['create:bookings'], (
            _parent: unknown,
            _args: unknown,
            context: UserContext
        ): boolean => isBookingAvailableIn(context.viewerCountry)),
        bookingFormTypes: withScope(Scope['create:bookings'], async ()
        : Promise<gqlType.BookingFormType[]> => clinicAccessService.listBookingFormTypes()),
        patientBooking: withScope(Scope['create:bookings'], async (
            _parent: unknown,
            args: { token: string },
            context: UserContext
        ): Promise<gqlType.PatientBookingView | null> => {
            enforceBookingBudget('token', context.clientIp)
            return appointmentService.getPatientBooking(args.token)
        }),
        // Any signed-in user. It claims pending invites and lists only that user's clinics,
        // so someone with no clinic gets an empty list (booking/access.ts).
        myBookingClinics: withAuthenticatedUser(async (
            _parent: unknown,
            _args: unknown,
            context: UserContext
        ): Promise<gqlType.BookingClinic[]> =>
            clinicAccessService.listMyBookingClinics(await bookingAccessForContext(context))),
        // The admin clinic-account picker on My Page. A member opens their own clinics through myBookingClinics.
        bookingClinics: withScope(Scope['write:clinic_memberships'], async (
            _parent: unknown,
            _args: unknown,
            context: UserContext
        ): Promise<gqlType.BookingClinic[]> =>
            clinicAccessService.listAllBookingClinics(await bookingAccessForContext(context))),
        bookingClinic: withClinicScope(CLINIC_SETUP_READ_SCOPES, async (
            _parent: unknown,
            args: { facilityId: string },
            context: UserContext
        ): Promise<gqlType.BookingClinic | null> =>
            clinicAccessService.getBookingClinic(args.facilityId, await bookingAccessForContext(context))),
        clinicMembers: withClinicScope(CLINIC_MEMBER_SCOPES, async (
            _parent: unknown,
            args: { facilityId: string },
            context: UserContext
        ): Promise<gqlType.ClinicMember[]> =>
            clinicAccessService.listClinicMembers(args.facilityId, await bookingAccessForContext(context))),
        clinicInterpreters: withClinicScope(CLINIC_READ_SCOPES, async (
            _parent: unknown,
            args: { facilityId: string },
            context: UserContext
        ): Promise<gqlType.ClinicInterpreter[]> =>
            interpreterService.listClinicInterpreters(args.facilityId, await bookingAccessForContext(context))),
        bookingSettings: withClinicScope(CLINIC_SETUP_READ_SCOPES, async (
            _parent: unknown,
            args: { facilityId: string },
            context: UserContext
        ): Promise<gqlType.BookingSettings | null> =>
            clinicAccessService.getBookingSettings(args.facilityId, await bookingAccessForContext(context))),
        bookingPaymentSettings: withClinicScope(CLINIC_READ_SCOPES, async (
            _parent: unknown,
            args: { facilityId: string },
            context: UserContext
        ): Promise<gqlType.BookingPaymentSettings | null> => paymentSettingsService.getBookingPaymentSettings(
            args.facilityId,
            await bookingAccessForContext(context),
            apiBaseUrl()
        )),
        clinicAppointments: withClinicScope(CLINIC_READ_SCOPES, async (
            _parent: unknown,
            args: { clinicId: string, from: string, to: string },
            context: UserContext
        ): Promise<gqlType.BookingAppointment[]> => appointmentService.listClinicAppointments(
            args.clinicId,
            args.from,
            args.to,
            await bookingAccessForContext(context)
        )),
        bookingSubmissions: withClinicScope(CLINIC_READ_SCOPES, async (
            _parent: unknown,
            args: { filters: gqlType.BookingSubmissionSearchFilters },
            context: UserContext
        ): Promise<gqlType.BookingSubmissionListItem[]> =>
            staffBookingService.searchBookingSubmissions(args.filters, await bookingAccessForContext(context))),
        bookingSubmissionsTotalCount: withClinicScope(CLINIC_READ_SCOPES, async (
            _parent: unknown,
            args: { filters: gqlType.BookingSubmissionSearchFilters },
            context: UserContext
        ): Promise<number> =>
            staffBookingService.countBookingSubmissions(args.filters, await bookingAccessForContext(context))),
        bookingSubmission: withClinicScope(CLINIC_READ_SCOPES, async (
            _parent: unknown,
            args: { id: string },
            context: UserContext
        ): Promise<gqlType.BookingSubmissionDetail | null> =>
            staffBookingService.getBookingSubmissionDetail(args.id, await bookingAccessForContext(context))),
        // Owners and staff export their own clinic, the people who already read its requests.
        // The service checks the facility through isClinicMember, so an admin who is not a member gets none.
        bookingExportColumns: withClinicScope(CLINIC_READ_SCOPES, async (
            _parent: unknown,
            args: { facilityId: string },
            context: UserContext
        ): Promise<gqlType.BookingExportColumn[]> => {
            const result = await bookingExportService.listBookingExportColumns(
                args.facilityId,
                await bookingAccessForContext(context)
            )
            convertErrorsToGqlErrors(result)
            return result.data
        }),
        bookingSubmissionsExport: withClinicScope(CLINIC_READ_SCOPES, async (
            _parent: unknown,
            args: { input: gqlType.BookingExportInput },
            context: UserContext
        ): Promise<gqlType.BookingExportFile> => {
            const result = await bookingExportService.exportBookings(
                args.input,
                await bookingAccessForContext(context),
                context.user?.sub
            )
            convertErrorsToGqlErrors(result)
            return result.data
        }),
        clinicAvailabilityWindows: withClinicScope(CLINIC_AVAILABILITY_SCOPES, async (
            _parent: unknown,
            args: { clinicSiteId: string, from: string, to: string },
            context: UserContext
        ): Promise<gqlType.ClinicAvailabilityWindow[]> => availabilityService.listClinicAvailabilityWindows(
            args.clinicSiteId,
            args.from,
            args.to,
            await bookingAccessForContext(context)
        )),
        clinicPractitioners: withClinicScope(CLINIC_AVAILABILITY_SCOPES, async (
            _parent: unknown,
            args: { clinicId: string },
            context: UserContext
        ): Promise<gqlType.BookingPractitioner[]> => availabilityService.listClinicPractitioners(
            args.clinicId,
            await bookingAccessForContext(context)
        )),
        clinicWeeklyHours: withClinicScope(CLINIC_AVAILABILITY_SCOPES, async (
            _parent: unknown,
            args: { clinicId: string },
            context: UserContext
        ): Promise<gqlType.ClinicWeeklyHours[]> => availabilityService.listClinicWeeklyHours(
            args.clinicId,
            await bookingAccessForContext(context)
        )),
        clinicAvailabilityClosures: withClinicScope(CLINIC_AVAILABILITY_SCOPES, async (
            _parent: unknown,
            args: { clinicId: string, from: string, to: string },
            context: UserContext
        ): Promise<gqlType.ClinicAvailabilityClosure[]> => availabilityService.listClinicAvailabilityClosures(
            args.clinicId,
            args.from,
            args.to,
            await bookingAccessForContext(context)
        )),
        facility: withScope(Scope['read:facilities'], async (_parent: unknown, args: { id: string; },
            context: UserContext)
        : Promise<FacilityParent> => {
            const queryResults = await facilityService.getFacilityById(args.id, {
                includeArchived: canReadArchivedFacilities(context.user)
            })

            convertErrorsToGqlErrors(queryResults)
            return queryResults.data
        }),
        facilityByGooglePlaceId: withScope(Scope['read:facilities'], async (
            _parent: unknown,
            args: { placeId: string },
            context: UserContext
        ): Promise<FacilityParent | null> => {
            const queryResults = await facilityService.getFacilityByGooglePlaceId(args.placeId.trim(), {
                includeArchived: canReadArchivedFacilities(context.user)
            })

            convertErrorsToGqlErrors(queryResults)
            return queryResults.data
        }),
        facilityMatchingMapsUrl: withScope(Scope['read:facilities'], async (
            _parent: unknown,
            args: { url: string },
            context: UserContext
        ): Promise<FacilityParent | null> => {
            // Signed-out visitors open short links on a per-address budget. Moderators do not.
            const queryResults = await facilityService.getFacilityMatchingMapsUrl(args.url.trim(), {
                includeArchived: canReadArchivedFacilities(context.user),
                shortLinkBudgetIp: holdsScope(context.user, Scope['write:submissions'])
                    ? undefined
                    : context.clientIp ?? 'unknown'
            })

            convertErrorsToGqlErrors(queryResults)
            return queryResults.data
        }),
        mapsPlacePreview: withScope(Scope['read:facilities'], async (
            _parent: unknown,
            args: { url: string, languageCode?: string | null },
            context: UserContext
        ): Promise<gqlType.MapsPlacePreview | null> => {
            const queryResults = await mapsPlacePreviewService.previewMapsPlace(
                args.url,
                args.languageCode,
                context.clientIp
            )
            convertErrorsToGqlErrors(queryResults)
            return queryResults.data
        }),
        suggestFacilityPlaces: withScope(Scope['write:facilities'], async (
            _parent: unknown,
            args: facilityPlaceService.SuggestFacilityPlacesInput,
            context: UserContext
        ): Promise<facilityPlaceService.FacilityPlaceCandidate[]> => {
            const queryResults = await facilityPlaceService.suggestFacilityPlaces(
                args,
                context.clientIp || 'unknown'
            )
            convertErrorsToGqlErrors(queryResults)
            return queryResults.data
        }),
        facilities: withScope(Scope['read:facilities'], async (_parent: unknown, args: { filters: gqlType.FacilitySearchFilters }, context: UserContext,
            info: GraphQLResolveInfo)
        : Promise<FacilityParent[]> => {
            assertArchiveFilterAllowed(args.filters?.archive, canReadArchivedFacilities(context.user))
            const queryResults = await facilityService.searchFacilities(args.filters, facilityListMaxLimit(info), {
                includeHidden: canReadArchivedFacilities(context.user)
            })

            convertErrorsToGqlErrors(queryResults)
            return queryResults.data
        }),
        facilitiesTotalCount: withScope(Scope['read:facilities'], async (_parent: unknown, args: {
            filters: gqlType.FacilitySearchFilters
        }, context: UserContext)
        : Promise<number> => {
            assertArchiveFilterAllowed(args.filters?.archive, canReadArchivedFacilities(context.user))
            const countResults = await facilityService.countFacilities(args.filters, {
                includeHidden: canReadArchivedFacilities(context.user)
            })

            convertErrorsToGqlErrors(countResults)
            return countResults.data
        }),

        healthcareProfessional: withScope(Scope['read:healthcareprofessionals'], async (_parent: unknown, args: {
            id: string
        }, context: UserContext)
        : Promise<ProfessionalParent> => {
            const matchingHealthcareProfessionalResult =
                await healthcareProfessionalService.getHealthcareProfessionalById(args.id, {
                    includeArchived: canReadArchivedProfessionals(context.user)
                })

            convertErrorsToGqlErrors(matchingHealthcareProfessionalResult)
            return matchingHealthcareProfessionalResult.data
        }),
        healthcareProfessionals: withScope(Scope['read:healthcareprofessionals'], async (_parent: unknown, args: {
            filters: gqlType.HealthcareProfessionalSearchFilters
        }, context: UserContext)
        : Promise<ProfessionalParent[]> => {
            assertArchiveFilterAllowed(args.filters?.archive, canReadArchivedProfessionals(context.user))
            const queryResults = await healthcareProfessionalService.searchProfessionals(args.filters)

            convertErrorsToGqlErrors(queryResults)

            return queryResults.data
        }),

        healthcareProfessionalsTotalCount: withScope(Scope['read:healthcareprofessionals'], async (_parent: unknown, args: {
            filters: gqlType.HealthcareProfessionalSearchFilters
        }, context: UserContext)
        : Promise<number> => {
            assertArchiveFilterAllowed(args.filters?.archive, canReadArchivedProfessionals(context.user))
            const countResults =
                await healthcareProfessionalService.countProfessionals(args.filters)

            convertErrorsToGqlErrors(countResults)
            return countResults.data
        }),

        submission: withScope(Scope['read:submissions'], async (_parent: unknown, args: { id: string })
        : Promise<gqlType.Submission | undefined> => {
            const matchingSubmissionResult = await submissionService.getSubmissionById(args.id)

            convertErrorsToGqlErrors(matchingSubmissionResult)
            return matchingSubmissionResult.data
        }),

        submissions: withScope(Scope['read:submissions'], async (_parent: unknown, args: { filters: gqlType.SubmissionSearchFilters })
        : Promise<gqlType.Submission[]> => {
            const matchingSubmissionsResult = await submissionService.searchSubmissions(args.filters)

            convertErrorsToGqlErrors(matchingSubmissionsResult)

            return matchingSubmissionsResult.data
        }),

        submissionsTotalCount: withScope(Scope['read:submissions'], async (_parent: unknown, args: { filters: gqlType.SubmissionSearchFilters })
        : Promise<number> => {
            const countResults = await submissionService.countSubmissions(args.filters)

            convertErrorsToGqlErrors(countResults)
            return countResults.data
        }),
        openCorrectionCounts: withScope(Scope['read:submissions'], async (
            _parent: unknown,
            args: { facilityIds: string[] }
        ): Promise<gqlType.OpenCorrectionCount[]> => {
            const result = await submissionService.countOpenCorrectionsByFacility(args.facilityIds)

            convertErrorsToGqlErrors(result)
            return result.data
        }),
        user: withScope(Scope['read:users'], async (_parent: unknown, args: { id: string })
        : Promise<gqlType.User | undefined> => {
            const matchingUserResult = await userService.getUserById(args.id)

            return matchingUserResult.data
        }),
        publishedLanguages: withScope(Scope['read:facilities'], (): gqlType.Locale[] =>
            PUBLISHED_LOCALES.map(locale => locale as gqlType.Locale)),
        specialties: withScope(Scope['read:facilities'], (): gqlType.SpecialtyDefinition[] => {
            const result = taxonomyService.listSpecialties()

            convertErrorsToGqlErrors(result)
            return result.data
        }),
        specialtyCategories: withScope(Scope['read:facilities'], (): gqlType.SpecialtyCategoryDefinition[] => {
            const result = taxonomyService.listSpecialtyCategories()

            convertErrorsToGqlErrors(result)
            return result.data
        }),
        languages: withScope(Scope['read:facilities'], (_parent: unknown, args: gqlType.QueryLanguagesArgs)
        : gqlType.LanguageDefinition[] => {
            const result = taxonomyService.listLanguages(args.publishedOnly)

            convertErrorsToGqlErrors(result)
            return result.data
        }),
        prefectures: withScope(Scope['read:facilities'], async ()
        : Promise<gqlType.Prefecture[]> => {
            const result = await cityService.listPrefectures()

            convertErrorsToGqlErrors(result)
            return result.data
        }),
        cities: withScope(Scope['read:facilities'], async (_parent: unknown, args: { prefecture?: string | null })
        : Promise<gqlType.City[]> => {
            const result = await cityService.listCities(args.prefecture)

            convertErrorsToGqlErrors(result)
            return result.data
        }),
        availablePrefectures: withScope(Scope['read:facilities'], async ()
        : Promise<gqlType.AvailablePrefecture[]> => {
            const result = await directoryCoverageService.listAvailablePrefectures()

            convertErrorsToGqlErrors(result)
            return result.data
        }),
        availableCities: withScope(Scope['read:facilities'], async (
            _parent: unknown,
            args: gqlType.QueryAvailableCitiesArgs
        ): Promise<gqlType.AvailableCity[]> => {
            const result = await directoryCoverageService.listAvailableCities(args.prefecture)

            convertErrorsToGqlErrors(result)
            return result.data
        }),
        availableSpecialties: withScope(Scope['read:facilities'], async (
            _parent: unknown,
            args: gqlType.QueryAvailableSpecialtiesArgs
        ): Promise<gqlType.AvailableSpecialty[]> => {
            const result = await directoryCoverageService.listAvailableSpecialties(args.prefecture)

            convertErrorsToGqlErrors(result)
            return result.data
        }),
        suggestCities: withScope(Scope['write:facilities'], async (_parent: unknown, args: { input: string })
        : Promise<gqlType.CitySuggestion[]> => {
            const result = await citySuggestionService.suggestCities(args.input)

            convertErrorsToGqlErrors(result)
            return result.data
        }),
        cityFacilities: withScope(Scope['read:facilities'], async (
            _parent: unknown,
            args: { prefecture: string, citySlug: string }
        ): Promise<FacilityParent[]> => {
            const result = await facilityService.listPublishedCityFacilities(args.prefecture, args.citySlug)

            convertErrorsToGqlErrors(result)
            return result.data
        })
    },

    Facility: {
        healthcareProfessionalIds: (parent: FacilityParent, _args: unknown, context: ApiContext)
        : string[] | Promise<string[]> =>
            parent.healthcareProfessionalIds ?? context.loaders.healthcareProfessionalIdsByFacility.load(parent.id),
        bookingEnabled: (parent: FacilityParent, _args: unknown, context: ApiContext): Promise<boolean> =>
            context.loaders.bookingEnabledByFacility.load(parent.id),
        city: (parent: FacilityParent, _args: unknown, context: ApiContext): Promise<gqlType.City | null> => {
            if (!parent.cityId) {
                return Promise.resolve(null)
            }

            return context.loaders.cityById.load(parent.cityId)
        },
        // Internal. The public only sees japaneseInsurance.
        japaneseInsuranceSource: (parent: FacilityParent, _args: unknown, context: ApiContext): string | null =>
            canReadModeratorNotes(context.user) ? parent.japaneseInsuranceSource ?? null : null,
        // A moderator note. Only users who can see archived facilities read it.
        archivedReason: (parent: FacilityParent, _args: unknown, context: ApiContext): string | null =>
            canReadArchivedFacilities(context.user) ? parent.archivedReason ?? null : null,
        // A moderator note, like archivedReason.
        hiddenReason: (parent: FacilityParent, _args: unknown, context: ApiContext): string | null =>
            canReadArchivedFacilities(context.user) ? parent.hiddenReason ?? null : null
    },

    HealthcareProfessional: {
        facilityIds: (parent: ProfessionalParent, _args: unknown, context: ApiContext)
        : string[] | Promise<string[]> =>
            parent.facilityIds ?? context.loaders.facilityIdsByProfessional.load(parent.id),
        // A moderator note. Only users who can see archived professionals read it.
        archivedReason: (parent: ProfessionalParent, _args: unknown, context: ApiContext): string | null =>
            canReadArchivedProfessionals(context.user) ? parent.archivedReason ?? null : null
    },

    Mutation: {
        // Listing claims, managed listings, and doctor profiles (docs/listing-claims.md).
        startListingClaim: withAuthenticatedUser(async (
            _parent: unknown,
            args: { facilityId: string },
            context: UserContext
        ): Promise<gqlType.ListingClaim> => resultData(
            await claimService.startListingClaim(args.facilityId, await listingAccessForContext(context))
        )),
        updateListingClaim: withAuthenticatedUser(async (
            _parent: unknown,
            args: { input: gqlType.UpdateListingClaimInput },
            context: UserContext
        ): Promise<gqlType.ListingClaim> => resultData(
            await claimService.updateListingClaim(args.input, await listingAccessForContext(context))
        )),
        createListingClaimDocumentUploadUrl: withAuthenticatedUser(async (
            _parent: unknown,
            args: { input: gqlType.CreateListingClaimDocumentUploadUrlInput },
            context: UserContext
        ): Promise<gqlType.ListingClaimDocumentUploadUrl> => resultData(
            await claimService.createListingClaimDocumentUploadUrl(
                args.input,
                await listingAccessForContext(context),
                apiBaseUrl()
            )
        )),
        setListingClaimDocument: withAuthenticatedUser(async (
            _parent: unknown,
            args: { input: gqlType.SetListingClaimDocumentInput },
            context: UserContext
        ): Promise<gqlType.ListingClaim> => resultData(
            await claimService.setListingClaimDocument(args.input, await listingAccessForContext(context))
        )),
        confirmListingClaimContactCode: withAuthenticatedUser(async (
            _parent: unknown,
            args: { claimId: string, code: string },
            context: UserContext
        ): Promise<gqlType.ListingClaim> => resultData(await claimService.confirmListingClaimContactCode(
            args.claimId,
            args.code,
            await listingAccessForContext(context)
        ))),
        submitListingClaim: withAuthenticatedUser(async (
            _parent: unknown,
            args: { claimId: string },
            context: UserContext
        ): Promise<gqlType.ListingClaim> => resultData(
            await claimService.submitListingClaim(args.claimId, await listingAccessForContext(context))
        )),
        withdrawListingClaim: withAuthenticatedUser(async (
            _parent: unknown,
            args: { claimId: string },
            context: UserContext
        ): Promise<gqlType.ListingClaim> => resultData(
            await claimService.withdrawListingClaim(args.claimId, await listingAccessForContext(context))
        )),
        startListingClaimCall: withScope(Scope['write:listing_claims'], async (
            _parent: unknown,
            args: { claimId: string }
        ): Promise<string> => resultData(await claimService.startListingClaimCall(args.claimId))),
        decideListingClaim: withScope(Scope['write:listing_claims'], async (
            _parent: unknown,
            args: { input: gqlType.DecideListingClaimInput },
            context: UserContext
        ): Promise<gqlType.ListingClaimReview> => resultData(
            await claimService.decideListingClaim(args.input, context.user.sub)
        )),
        updateManagedListing: withAuthenticatedUser(async (
            _parent: unknown,
            args: { input: gqlType.UpdateManagedListingInput },
            context: UserContext
        ): Promise<gqlType.ManagedListing> => resultData(
            await listingService.updateManagedListing(args.input, await listingAccessForContext(context))
        )),
        requestListingChange: withAuthenticatedUser(async (
            _parent: unknown,
            args: { input: gqlType.RequestListingChangeInput },
            context: UserContext
        ): Promise<gqlType.ListingChangeRequest> => resultData(
            await listingService.requestListingChange(args.input, await listingAccessForContext(context))
        )),
        withdrawListingChangeRequest: withAuthenticatedUser(async (
            _parent: unknown,
            args: { requestId: string },
            context: UserContext
        ): Promise<gqlType.ListingChangeRequest> => resultData(
            await changeRequests.withdrawChangeRequest(args.requestId, context.user.sub)
        )),
        decideListingChangeRequest: withScope(Scope['write:listing_claims'], async (
            _parent: unknown,
            args: { input: gqlType.DecideListingChangeRequestInput },
            context: UserContext
        ): Promise<gqlType.ListingChangeRequest> => resultData(
            await changeRequests.decideChangeRequest(args.input, context.user.sub)
        )),
        inviteProfessional: withAuthenticatedUser(async (
            _parent: unknown,
            args: { input: gqlType.InviteProfessionalInput },
            context: UserContext
        ): Promise<gqlType.ManagedProfessional> => resultData(
            await listingService.inviteProfessional(args.input, await listingAccessForContext(context))
        )),
        updateMyProfessionalProfile: withAuthenticatedUser(async (
            _parent: unknown,
            args: { input: gqlType.UpdateMyProfessionalProfileInput },
            context: UserContext
        ): Promise<gqlType.MyProfessionalProfile> => resultData(
            await professionalService.updateMyProfessionalProfile(args.input, await listingAccessForContext(context))
        )),
        submitMyLicense: withAuthenticatedUser(async (
            _parent: unknown,
            args: { input: gqlType.SubmitMyLicenseInput },
            context: UserContext
        ): Promise<gqlType.MyProfessionalProfile> => resultData(
            await professionalService.submitMyLicense(args.input, await listingAccessForContext(context))
        )),
        requestMyProfileChange: withAuthenticatedUser(async (
            _parent: unknown,
            args: { input: gqlType.RequestMyProfileChangeInput },
            context: UserContext
        ): Promise<gqlType.ListingChangeRequest> => resultData(
            await professionalService.requestMyProfileChange(args.input, await listingAccessForContext(context))
        )),
        decideProfessionalLicense: withScope(Scope['write:listing_claims'], async (
            _parent: unknown,
            args: { input: gqlType.DecideProfessionalLicenseInput },
            context: UserContext
        ): Promise<gqlType.ProfessionalLicenseCheck> => resultData(
            await professionalService.decideProfessionalLicense(args.input, context.user.sub)
        )),
        setBookingPlan: withScope(Scope['write:clinic_memberships'], async (
            _parent: unknown,
            args: { input: gqlType.SetBookingPlanInput },
            context: UserContext
        ): Promise<boolean> => resultData(
            await listingService.setBookingPlan(args.input.facilityId, args.input.enabled, context.user.sub)
        )),
        createFacility: withScope(Scope['write:facilities'], async (_parent: unknown, args: {
            input: gqlType.CreateFacilityInput
        }, context: UserContext): Promise<FacilityParent> => {
            const newFacilityResult = await facilityService.createFacility(args.input, context.user.sub)

            convertErrorsToGqlErrors(newFacilityResult)
            return newFacilityResult.data
        }),

        updateFacility: withScope(Scope['write:facilities'], async (_parent: unknown, args: {
            id: string,
            input: gqlType.UpdateFacilityInput
        }, context: UserContext): Promise<FacilityParent> => {
            const updateFacilityResult = await facilityService.updateFacility(args.id, args.input, context.user.sub)

            convertErrorsToGqlErrors(updateFacilityResult)
            return updateFacilityResult.data
        }),
        confirmFacilityPlaceId: withScope(Scope['write:facilities'], async (
            _parent: unknown,
            args: { facilityId: string, placeId: string },
            context: UserContext
        ): Promise<FacilityParent> => {
            const result = await facilityPlaceService.confirmFacilityPlaceId(
                args.facilityId,
                args.placeId,
                context.user.sub
            )
            convertErrorsToGqlErrors(result)
            return result.data as gqlType.Facility
        }),

        // Archiving replaced deleting. It takes the scope the delete took, and nothing is deleted.
        archiveFacility: withScope(Scope['delete:facilities'], async (_parent: unknown, args: {
            id: string,
            reason: string
        }, context: UserContext): Promise<FacilityParent> => {
            const result = await archiveService.archiveFacility(args.id, args.reason, context.user.sub)

            convertErrorsToGqlErrors(result)
            return result.data
        }),
        unarchiveFacility: withScope(Scope['delete:facilities'], async (_parent: unknown, args: {
            id: string
        }, context: UserContext): Promise<FacilityParent> => {
            const result = await archiveService.unarchiveFacility(args.id, context.user.sub)

            convertErrorsToGqlErrors(result)
            return result.data
        }),
        // Hiding is an edit a moderator can undo, so it takes the edit scope, not the delete one.
        hideFacility: withScope(Scope['write:facilities'], async (_parent: unknown, args: {
            id: string,
            reason: string
        }, context: UserContext): Promise<FacilityParent> => {
            const result = await facilityVisibilityService.hideFacility(args.id, args.reason, context.user.sub)

            convertErrorsToGqlErrors(result)
            return result.data
        }),
        unhideFacility: withScope(Scope['write:facilities'], async (_parent: unknown, args: {
            id: string
        }, context: UserContext): Promise<FacilityParent> => {
            const result = await facilityVisibilityService.unhideFacility(args.id, context.user.sub)

            convertErrorsToGqlErrors(result)
            return result.data
        }),

        createHealthcareProfessional: withScope(Scope['write:healthcareprofessionals'], async (_parent: unknown, args: {
            input: gqlType.CreateHealthcareProfessionalInput
        }, context: UserContext): Promise<gqlType.HealthcareProfessional> => {
            const newHealthcareProfessionalResult = await healthcareProfessionalService
                .createHealthcareProfessional(args.input, context.user.sub)

            convertErrorsToGqlErrors(newHealthcareProfessionalResult)
            return newHealthcareProfessionalResult.data
        }),

        updateHealthcareProfessional: withScope(Scope['write:healthcareprofessionals'], async (_parent: unknown, args: {
            id: string,
            input: gqlType.UpdateHealthcareProfessionalInput
        }, context: UserContext): Promise<gqlType.HealthcareProfessional> => {
            const updateHealthcareProfessionalResult = await healthcareProfessionalService
                .updateHealthcareProfessional(args.id, args.input, context.user.sub)

            convertErrorsToGqlErrors(updateHealthcareProfessionalResult)
            return updateHealthcareProfessionalResult.data
        }),

        archiveHealthcareProfessional: withScope(Scope['delete:healthcareprofessionals'], async (_parent: unknown, args: {
            id: string,
            reason: string
        }, context: UserContext): Promise<ProfessionalParent> => {
            const result = await archiveService.archiveHealthcareProfessional(args.id, args.reason, context.user.sub)

            convertErrorsToGqlErrors(result)
            return result.data
        }),
        unarchiveHealthcareProfessional: withScope(Scope['delete:healthcareprofessionals'], async (_parent: unknown, args: {
            id: string
        }, context: UserContext): Promise<ProfessionalParent> => {
            const result = await archiveService.unarchiveHealthcareProfessional(args.id, context.user.sub)

            convertErrorsToGqlErrors(result)
            return result.data
        }),
        deleteHealthcareProfessional: withScope(Scope['purge:healthcareprofessionals'], async (_parent: unknown, args: {
            id: string
        }, context: UserContext): Promise<gqlType.DeleteResult> => {
            const result = await professionalDeletionService.deleteHealthcareProfessional(args.id, context.user.sub)

            convertErrorsToGqlErrors(result)
            return result.data
        }),

        // Signed-out visitors hold create:submissions. Valid input spends a per-address budget before any write.
        createSubmission: withAnyScope([Scope['write:submissions'], Scope['create:submissions']], async (_parent: unknown, args: {
            input: gqlType.CreateSubmissionInput
        }, context: UserContext): Promise<gqlType.Submission> => {
            const allowWrite = holdsScope(context.user, Scope['write:submissions'])
                ? undefined
                : () => allowBookingCall('submission', context.clientIp || 'unknown')
            const createSubmissionResult = await submissionService.createSubmission(
                args.input,
                context.user.sub,
                { allowWrite }
            )

            convertErrorsToGqlErrors(createSubmissionResult)
            return createSubmissionResult.data
        }),

        // Signed-out visitors hold create:submissions. The per-address budget comes first.
        submitFacilityCorrection: withAnyScope([Scope['write:submissions'], Scope['create:submissions']], async (
            _parent: unknown,
            args: { input: gqlType.FacilityCorrectionInput },
            context: UserContext
        ): Promise<gqlType.FacilityCorrectionResult> => {
            enforceBookingBudget('correction', context.clientIp)
            const result = await facilityCorrectionService.submitFacilityCorrection(args.input, context.user.sub)

            convertErrorsToGqlErrors(result)
            return result.data
        }),

        updateSubmission: withScope(Scope['write:submissions'], async (_parent: unknown, args: {
            id: string,
            input: gqlType.UpdateSubmissionInput
        }, context: UserContext): Promise<gqlType.Submission> => {
            const updatedSubmissionResult = await submissionService.updateSubmission(
                args.id,
                args.input,
                context.user.sub
            )

            convertErrorsToGqlErrors(updatedSubmissionResult)
            return updatedSubmissionResult.data
        }),

        deleteSubmission: withScope(Scope['delete:submissions'], async (_parent: unknown, args: {
            id: string
        }, context: UserContext): Promise<gqlType.DeleteResult> => {
            const deleteSubmissionResult = await submissionService.deleteSubmission(args.id, context.user.sub)

            convertErrorsToGqlErrors(deleteSubmissionResult)
            return deleteSubmissionResult.data
        }),
        createUser: withScope(Scope['write:users'], async (_parent: unknown, args: { input: gqlType.CreateUserInput })
        : Promise<gqlType.User> => {
            const createUserResult = await userService.createUser(args.input)

            return createUserResult.data
        }),
        updateUser: withScope(Scope['write:users'], async (_parent: unknown, args: { id: string, input: gqlType.UpdateUserInput })
        : Promise<gqlType.User> => {
            const updateUserResult = await userService.updateUser(args.id, args.input)

            return updateUserResult.data
        }),
        recordCityPlaceId: withScope(Scope['write:facilities'], async (
            _parent: unknown,
            args: { cityId: string, placeId: string }
        ): Promise<gqlType.City> => {
            const result = await citySuggestionService.recordCityPlaceId(args.cityId, args.placeId)

            convertErrorsToGqlErrors(result)
            if (!result.data) {
                throw new GraphQLError('City was not found', {
                    extensions: { code: 'NOT_FOUND', http: { status: 404 } }
                })
            }
            return result.data
        }),

        createBookingUploadUrl: withScope(Scope['create:bookings'], async (_parent: unknown, args: {
            input: gqlType.CreateBookingUploadUrlInput
        }, context: UserContext): Promise<gqlType.BookingUploadUrl> => {
            assertBookingRegion(context.viewerCountry)
            enforceBookingBudget('upload', context.clientIp)
            const result = await bookingService.createBookingUploadUrl(
                args.input,
                envVariables.apiURL() || 'http://127.0.0.1:4000'
            )
            convertErrorsToGqlErrors(result)
            return result.data
        }),

        submitBooking: withScope(Scope['create:bookings'], async (_parent: unknown, args: {
            input: gqlType.SubmitBookingInput
        }, context: UserContext): Promise<gqlType.BookingSubmissionResult> => {
            assertBookingRegion(context.viewerCountry)
            enforceBookingBudget('submit', context.clientIp)
            if (args.input.smsOptIn === true) {
                enforceBookingBudget('smsSubmit', context.clientIp)
            }
            const result = await bookingService.submitBooking(args.input)
            convertErrorsToGqlErrors(result)
            return result.data
        }),

        requestBookingSmsCode: withScope(Scope['create:bookings'], async (_parent: unknown, args: {
            input: gqlType.RequestBookingSmsCodeInput
        }, context: UserContext): Promise<gqlType.BookingSmsCode> => {
            assertBookingRegion(context.viewerCountry)
            enforceBookingBudget('smsCode', context.clientIp)
            const result = await bookingSmsCodeService.requestBookingSmsCode(args.input)
            convertErrorsToGqlErrors(result)
            return result.data
        }),

        bookingUploadDownloadUrl: withClinicScope(CLINIC_READ_SCOPES, async (_parent: unknown, args: {
            uploadId: string
            disposition?: gqlType.BookingUploadDisposition | null
        }, context: UserContext): Promise<gqlType.BookingUploadDownloadUrl> => {
            const result = await staffBookingService.createStaffBookingDownloadUrl(
                args.uploadId,
                envVariables.apiURL() || 'http://127.0.0.1:4000',
                await bookingAccessForContext(context),
                args.disposition ?? undefined,
                context.user?.sub
            )
            convertErrorsToGqlErrors(result)
            return result.data
        }),

        createClinicAvailabilityWindow: withClinicScope(CLINIC_AVAILABILITY_SCOPES, async (
            _parent: unknown,
            args: { input: gqlType.CreateClinicAvailabilityWindowInput },
            context: UserContext
        ): Promise<gqlType.ClinicAvailabilityWindow> => {
            const result = await availabilityService.createClinicAvailabilityWindow(
                args.input,
                context.user?.sub,
                await bookingAccessForContext(context)
            )
            convertErrorsToGqlErrors(result)
            return result.data
        }),

        deleteClinicAvailabilityWindow: withClinicScope(CLINIC_AVAILABILITY_SCOPES, async (
            _parent: unknown,
            args: { id: string },
            context: UserContext
        ): Promise<gqlType.DeleteResult> => {
            const result = await availabilityService.deleteClinicAvailabilityWindow(
                args.id,
                await bookingAccessForContext(context)
            )
            convertErrorsToGqlErrors(result)
            return result.data
        }),

        setClinicWeeklyHours: withClinicScope(CLINIC_AVAILABILITY_SCOPES, async (
            _parent: unknown,
            args: { input: gqlType.SetClinicWeeklyHoursInput },
            context: UserContext
        ): Promise<gqlType.ClinicWeeklyHours[]> => {
            const result = await availabilityService.setClinicWeeklyHours(
                args.input,
                context.user?.sub,
                await bookingAccessForContext(context)
            )
            convertErrorsToGqlErrors(result)
            return result.data
        }),

        createClinicAvailabilityClosure: withClinicScope(CLINIC_AVAILABILITY_SCOPES, async (
            _parent: unknown,
            args: { input: gqlType.CreateClinicAvailabilityClosureInput },
            context: UserContext
        ): Promise<gqlType.ClinicAvailabilityClosure> => {
            const result = await availabilityService.createClinicAvailabilityClosure(
                args.input,
                context.user?.sub,
                await bookingAccessForContext(context)
            )
            convertErrorsToGqlErrors(result)
            return result.data
        }),

        deleteClinicAvailabilityClosure: withClinicScope(CLINIC_AVAILABILITY_SCOPES, async (
            _parent: unknown,
            args: { id: string },
            context: UserContext
        ): Promise<gqlType.DeleteResult> => {
            const result = await availabilityService.deleteClinicAvailabilityClosure(
                args.id,
                await bookingAccessForContext(context)
            )
            convertErrorsToGqlErrors(result)
            return result.data
        }),

        updateBookingAppointmentStatus: withClinicScope(CLINIC_STATUS_SCOPES, async (
            _parent: unknown,
            args: { input: gqlType.UpdateBookingAppointmentStatusInput },
            context: UserContext
        ): Promise<gqlType.BookingAppointment> => {
            const result = await appointmentService.updateAppointmentStatus(
                args.input,
                await bookingAccessForContext(context),
                context.user?.sub
            )
            convertErrorsToGqlErrors(result)
            return result.data
        }),

        // The patient is signed out. The private token is the credential.
        cancelBookingByToken: withScope(Scope['create:bookings'], async (
            _parent: unknown,
            args: { input: gqlType.CancelBookingByTokenInput },
            context: UserContext
        ): Promise<gqlType.PatientBookingView> => {
            enforceBookingBudget('token', context.clientIp)
            const result = await appointmentService.cancelBookingByToken(args.input)
            convertErrorsToGqlErrors(result)
            return result.data
        }),

        inviteClinicMember: withClinicScope(CLINIC_MEMBER_SCOPES, async (
            _parent: unknown,
            args: { input: gqlType.InviteClinicMemberInput },
            context: UserContext
        ): Promise<gqlType.ClinicMember> => {
            const result = await clinicAccessService.inviteClinicMember(
                args.input,
                await bookingAccessForContext(context),
                context.user?.sub
            )
            convertErrorsToGqlErrors(result)
            return result.data
        }),

        removeClinicMember: withClinicScope(CLINIC_MEMBER_SCOPES, async (
            _parent: unknown,
            args: { id: string },
            context: UserContext
        ): Promise<gqlType.DeleteResult> => {
            const result = await clinicAccessService.removeClinicMember(args.id, await bookingAccessForContext(context))
            convertErrorsToGqlErrors(result)
            return result.data
        }),

        updateBookingSettings: withClinicScope(CLINIC_SETTINGS_SCOPES, async (
            _parent: unknown,
            args: { input: gqlType.UpdateBookingSettingsInput },
            context: UserContext
        ): Promise<gqlType.BookingSettings> => {
            const result = await clinicAccessService.updateBookingSettings(
                args.input,
                await bookingAccessForContext(context)
            )
            convertErrorsToGqlErrors(result)
            return result.data
        }),

        updateBookingPaymentSettings: withClinicScope(CLINIC_SETTINGS_SCOPES, async (
            _parent: unknown,
            args: { input: gqlType.UpdateBookingPaymentSettingsInput },
            context: UserContext
        ): Promise<gqlType.BookingPaymentSettings> => {
            const result = await paymentSettingsService.updateBookingPaymentSettings(
                args.input,
                await bookingAccessForContext(context),
                apiBaseUrl()
            )
            convertErrorsToGqlErrors(result)
            return result.data
        }),

        createPaymentQrUploadUrl: withClinicScope(CLINIC_SETTINGS_SCOPES, async (
            _parent: unknown,
            args: { input: gqlType.CreatePaymentQrUploadUrlInput },
            context: UserContext
        ): Promise<gqlType.PaymentQrUploadUrl> => {
            const result = await paymentSettingsService.createPaymentQrUploadUrl(
                args.input,
                await bookingAccessForContext(context),
                apiBaseUrl()
            )
            convertErrorsToGqlErrors(result)
            return result.data
        }),

        saveClinicInterpreter: withClinicScope(CLINIC_SETTINGS_SCOPES, async (
            _parent: unknown,
            args: { input: gqlType.SaveClinicInterpreterInput },
            context: UserContext
        ): Promise<gqlType.ClinicInterpreter> => {
            const result = await interpreterService.saveClinicInterpreter(
                args.input,
                await bookingAccessForContext(context)
            )
            convertErrorsToGqlErrors(result)
            return result.data
        }),

        deleteClinicInterpreter: withClinicScope(CLINIC_SETTINGS_SCOPES, async (
            _parent: unknown,
            args: { id: string },
            context: UserContext
        ): Promise<gqlType.DeleteResult> => {
            const result = await interpreterService.deleteClinicInterpreter(
                args.id,
                await bookingAccessForContext(context)
            )
            convertErrorsToGqlErrors(result)
            return result.data
        }),

        // CLINIC_SETTINGS_SCOPES lets an owner reach the service, which refuses anyone
        // canChangeInterpretation does not allow.
        setBookingInterpretation: withClinicScope(CLINIC_ADD_ON_SCOPES, async (
            _parent: unknown,
            args: { input: gqlType.SetBookingInterpretationInput },
            context: UserContext
        ): Promise<gqlType.BookingSettings> => {
            const result = await clinicAccessService.setBookingInterpretation(
                args.input,
                await bookingAccessForContext(context)
            )
            convertErrorsToGqlErrors(result)
            return result.data
        }),

        // Same scope as interpretation; the service refuses anyone canChangeSms does not allow.
        setBookingSms: withClinicScope(CLINIC_ADD_ON_SCOPES, async (
            _parent: unknown,
            args: { input: gqlType.SetBookingSmsInput },
            context: UserContext
        ): Promise<gqlType.BookingSettings> => {
            const result = await clinicAccessService.setBookingSms(
                args.input,
                await bookingAccessForContext(context)
            )
            convertErrorsToGqlErrors(result)
            return result.data
        })
    }
}

/** The API's own origin, for local upload and preview URLs when files are not on S3. */
function apiBaseUrl(): string {
    return envVariables.apiURL() || 'http://127.0.0.1:4000'
}

/** Refuses a signed-out call once this address has used its budget (booking/rateLimits.ts). */
function enforceBookingBudget(budget: BookingBudget, clientIp: string | undefined): void {
    if (allowBookingCall(budget, clientIp || 'unknown')) {
        return
    }
    logger.warn(`Signed-out ${budget} limit reached`)
    // Past the SMS budget the patient can still book by email, and the Book page says so.
    const refusal = budget === 'smsSubmit' || budget === 'smsCode'
        ? { field: 'smsOptIn', errorCode: ErrorCode.SMS_LIMIT_REACHED, httpStatus: 429 }
        : { field: 'clientIp', errorCode: ErrorCode.TOO_MANY_REQUESTS, httpStatus: 429 }
    convertErrorsToGqlErrors({ data: undefined, hasErrors: true, errors: [refusal] })
}

/**
 * The public only lists active records. Asking for ARCHIVED or ALL without the scope to edit
 * that kind of record is refused, not quietly narrowed, so a moderation list never looks complete
 * when it is not.
 */
export function assertArchiveFilterAllowed(
    archive: gqlType.ArchiveFilter | null | undefined,
    canReadArchived: boolean
): void {
    if (archive === null || archive === undefined || archive === gqlType.ArchiveFilter.Active || canReadArchived) {
        return
    }

    throw new GraphQLError('User is not authorized', {
        extensions: { code: 'UNAUTHORIZED', http: { status: 403 } }
    })
}

/** The result's data, after its errors became a GraphQL error. */
function resultData<T>(result: Result<T>): T {
    convertErrorsToGqlErrors(result)
    return result.data
}

function convertErrorsToGqlErrors(resultObject: Result<unknown>): void {
    if (resultObject.hasErrors) {
        logger.info(`Errors sent to user: ${JSON.stringify(resultObject.errors)}`)

        throw new GraphQLError('Validation Failed', {
            extensions: {
                code: 'BAD_USER_INPUT',
                errors: resultObject.errors
            }
        })
    }
}

export default resolvers
