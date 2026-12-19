# Listing Verification

A clinic can manage its own listing on Find a Doc without taking bookings with us, and a doctor can manage their own profile. This page explains how the parts fit together: who proves what, where each piece of data lives, how the uploaded documents are stored and deleted, and which code owns each step.

The API's rule document is `apps/server/docs/listing-claims.md`. When the rules change, update both.

## The parts

```text
 clinics.findadoc.jp (apps/clinics)              admin.findadoc.jp (apps/admin)
 ┌──────────────────────────────┐                ┌──────────────────────────────┐
 │ /claim, /claim/{id}          │                │ /claims, /claims/{id}        │
 │ /{facilityId}?tab=listing    │                │ /change-requests             │
 │ /{facilityId}?tab=doctors    │                │ /license-checks              │
 │ /profile                     │                │ "Takes bookings" switch      │
 └──────────────┬───────────────┘                └──────────────┬───────────────┘
                │ GraphQL (Auth0 token)                          │ GraphQL (Auth0 token,
                ▼                                                ▼  write:listing_claims)
 ┌────────────────────────────────────────────────────────────────────────────────┐
 │ API (apps/server/src/listing)                                                  │
 │ access.ts → claimService.ts, listingService.ts, changeRequests.ts,             │
 │             professionalService.ts, bookingPlans.ts                            │
 └───────┬──────────────────────────────┬──────────────────────────────┬──────────┘
         │ Kysely                       │ presigned PUT / GET          │ DeleteObject
         ▼                              ▼                              ▼
 ┌──────────────────┐        ┌───────────────────────────────┐   ┌──────────────────────┐
 │ Postgres         │        │ S3 findadoc-uploads-{account} │◄──│ findadoc-booking-    │
 │ listing_claims … │        │ uploads/claim/{claim}/{id}.*  │   │ purge (daily Lambda) │
 └──────────────────┘        └───────────────────────────────┘   └──────────────────────┘
```

The browser talks only to the API, except for the document file itself, which it sends straight to S3 with a URL the API signed. The site (`apps/web`) has no sign-in. Its clinic page links to `https://clinics.findadoc.jp/claim?facility={id}` under the correction prompt.

## Who proves what

| Person | Proves | How | Then can |
| --- | --- | --- | --- |
| Clinic representative | They act for the clinic | Name, role, and an attestation; one official document; a contact check (below) | Own the listing: edit it, invite doctors |
| Clinic staff | Nothing extra | Invited by the owner (booking clinics only, for now) | See the listing |
| Doctor | They are the listed doctor and licensed | The owner invites their email; they sign in with it; they give their 医籍登録番号 and registration year | Edit their own profile |
| Moderator | Holds `write:listing_claims` | Auth0 role (Moderator, Admin, Dev) | Decide claims, changes, and licenses |
| Admin | Holds `write:clinic_memberships` | Auth0 role | Turn bookings on or off for a clinic |

The contact check passes on its own when the claimant's verified sign-in email is on the clinic website's own domain (`emailMatchesWebsite` in `claimRules.ts`; shared mail domains such as `gmail.com` or `docomo.ne.jp` never count). Otherwise the claimant presses "Email the code" on the sent claim's page (`emailListingClaimContactCode`). The API emails a 6-digit code to the email that was on the listing before the claim, in Japanese and English, naming the claimant and their role; whoever reads that inbox passes it on, and the claimant types it on the claim's page. No one has to phone, so a moderator who does not speak Japanese can run the check. A claim gets at most 5 emails, one every 10 minutes (`CONTACT_CODE_EMAIL_MAX`, `CONTACT_CODE_EMAIL_INTERVAL_MS`).

The phone call is the fallback, for a listing with no email or a claimant who cannot get the email. A moderator presses "Start phone check" in the admin app, which makes a 6-digit code and shows it once. The moderator calls the number that was on the listing before the claim, asks for the claimant by name, and reads the code. The listing's email and phone cannot be changed until the claim is approved, so a claimant cannot point the email or the call at themself. An emailed code and a call code share one slot: the newer one replaces the older.

## Data model

All five tables come from `apps/server/supabase/migrations/20261218090000_listing_claims.sql`. Row-level security is on, the public roles have no grants, and only `findadoc_api` reads and writes them.

| Table | One row is | Key columns |
| --- | --- | --- |
| `listing_claims` | One person's request to manage one facility | `facility_id`, `auth0_sub`, `email` (verified, lower-case), `status`, `claimant_name`, `claimant_title`, `attested_at`, `email_domain_matched`, `contact_code_hash`, `contact_code_attempts`, `contact_verified_at`, `document_kind`, `document_object_key`, `document_content_type`, `submitted_at`, `decided_by`, `decided_at`, `decision_note` |
| `facility_verifications` | Proof that a facility's owner was checked | `facility_id` (primary key), `source` (`claim` or `admin`), `claim_id`, `verified_by`, `verified_at` |
| `booking_plans` | A facility that takes bookings with us | `facility_id`, `source` (`backfill` or `admin`) |
| `professional_accounts` | A doctor's link to a sign-in | `hps_id` (unique), `invited_email`, `invited_by_facility_id`, `auth0_sub` (null until they sign in), `license_status`, `license_number`, `license_year`, `license_decided_at` |
| `listing_change_requests` | An owner's or doctor's change that waits for a moderator | `facility_id` or `hps_id` (exactly one), `changes` (jsonb), `status`, `requested_by`, `decided_by`, `decision_note` |

Ownership itself is not a new table. Approval adds a claimed `owner` row to `clinic_memberships`, the table bookings already use, and writes `facility_verifications`. A facility is managed through the listing when it has both.

The database enforces the rules the code relies on, so a bug cannot store a half-done claim:

- one open (`draft` or `pending`) claim per person per facility (`listing_claims_open_key`);
- a `pending`, `approved`, or `rejected` claim has a name, a title, an attestation, a document, and `submitted_at` (`listing_claims_pending_complete`);
- an `approved` claim passed the contact check (`listing_claims_approved_contact`);
- `decided_at` is set exactly when the claim is `approved` or `rejected`;
- one pending change request per facility or doctor;
- a license number is 1 to 6 digits and a year between 1940 and 2100.

## A claim's life

```text
 startListingClaim ──► draft ──submitListingClaim──► pending ──decide(approve)──► approved
                         │                             │   └──decide(reject)───► rejected
                         └──────withdraw───────────────┴──withdraw─────────────► withdrawn
```

1. **Start** (`startListingClaim`). The facility must be claimable (`isClaimableFacility`: published, not archived or hidden, with a city, or a confirmed online clinic; a [test clinic](#test-clinics) is claimable while hidden). Someone who already manages the listing is refused. A clinic that already has an owner can still be claimed, and approval adds a second owner, so the moderator checks the claimant as carefully as the first. Starting again returns the open claim. The API records whether the email matches the website.
2. **About you** (`updateListingClaim`). Name, title, and `attest: true`.
3. **Document** (`createListingClaimDocumentUploadUrl`, then `setListingClaimDocument`). See [Documents](#documents).
4. **Send** (`submitListingClaim`). Needs steps 2 and 3. The contact check does not have to be done yet: moderators work from the queue of sent claims, so the call happens after sending.
5. **Contact check** (`emailListingClaimContactCode` by the claimant, or `startListingClaimCall` by a moderator, then `confirmListingClaimContactCode` by the claimant). Works on a `draft` or `pending` claim; the clinics app offers the email once the claim is sent. The email needs the claimant's name and role, which the email names.
6. **Decide** (`decideListingClaim`). Approval needs the contact check. Rejection needs a note, which the claimant sees.

Every status change is a compare-and-set on the old status, so two moderators, or a moderator and a withdrawing claimant, cannot both win. Approval runs in one transaction: set `approved`, add the `owner` membership for the claimant's Auth0 `sub`, and write `facility_verifications`.

The contact code is stored as `sha256("{claimId}:{code}")`, never in clear and never in a log, and compared in constant time. Five wrong codes lock the step until a new code is emailed or a moderator starts a new call; either resets the count. The hash is cleared when the check passes and when the claim is decided or withdrawn.

## Documents

A claimant uploads one document: 保険医療機関指定通知書, a copy of the 診療所開設届 (or 開設許可), or the 履歴事項全部証明書 of the clinic's medical corporation. It is legal paperwork, not patient data, but it names people, so only moderators can open it.

### Where it is stored

| | |
| --- | --- |
| Bucket | `findadoc-uploads-{account}` in Tokyo (`infra/lib/uploadsStack.ts`), shared with booking uploads and clinic assets |
| Key | `uploads/claim/{claimId}/{uploadId}.{pdf\|jpg\|png}`. Both ids are UUIDs. The key never holds the file's own name, which could name a person. `isSafeClaimDocumentKey` checks the shape everywhere a key is used. |
| Database | `listing_claims.document_object_key`, `document_content_type`, and `document_kind`. The file is never stored in Postgres. |
| Encryption | SSE-S3 at rest; the bucket refuses plain HTTP (`enforceSSL`) |
| Access | All public access is blocked and there are no public objects. Bucket ownership is enforced, so there are no object ACLs. |
| Locally | With `STORAGE_BACKEND` unset, the API stores files under its local upload folder and serves them at `/dev-uploads/{key}` |

### Upload

1. The claims page checks the type (PDF, JPEG, PNG) and size (8 MB at most, `CLAIM_DOCUMENT_MAX_BYTES`, the same cap as booking uploads) before it asks.
2. `createListingClaimDocumentUploadUrl` checks the claim is the caller's own draft and checks type and size again. It returns a presigned PUT for a new key, valid for 15 minutes. S3 signs the content type and length, so the browser cannot send a different type or a bigger file.
3. The browser PUTs the file straight to S3. The API never receives the bytes.
4. `setListingClaimDocument` checks the key belongs to this claim (`isClaimDocumentKeyFor`), checks with `HeadObject` that the object exists and is within the size cap, then saves the key, the kind, and the content type. If the claim already had a document, the old object is deleted at once.

### Reading

Only `listingClaimDocumentUrl` reads a document, and only with `write:listing_claims`. It returns a presigned GET valid for 5 minutes with `Content-Disposition: inline` and a neutral file name (`claim-document.pdf`). The admin app opens it in a new tab with `noopener,noreferrer`. The claimant can replace the document while the claim is a draft but cannot download it again, and the clinics app never shows it.

### Deleting

| When | What deletes it | How |
| --- | --- | --- |
| The claimant replaces the document | The API, in `setListingClaimDocument` | `DeleteObject` at once |
| The claimant withdraws the claim | The API, in `withdrawListingClaim` | `DeleteObject` at once, then the key is cleared |
| 90 days after the claim is approved or rejected | The `findadoc-booking-purge` Lambda, daily (`purgeListingData` in `src/listing/purge.ts`) | Deletes the object, then clears the key |
| A draft untouched for 90 days | The same purge | Deletes the object, then the claim row |
| A file uploaded but never attached to a claim | S3 lifecycle rule `expire-claim-documents` | Expires every object under `uploads/claim/` 365 days after upload |

The purge deletes the object first and clears the database key only after S3 confirms, so a failed delete is retried the next day instead of being forgotten. If any delete fails, the Lambda run fails, and the existing purge alarm fires. Nothing logs a key.

IAM is narrow: the API role may `PutObject` and `GetObject` on `uploads/*` and `DeleteObject` on `uploads/claim/*` only; the purge role may `DeleteObject` on `uploads/booking/*` and `uploads/claim/*` only. `infra/test/uploadsStack.test.ts` fails if either grows.

## Editing a managed listing

`updateManagedListing` saves at once, through the same `updateFacility` service as moderation, and every change goes to the audit log: phone, website, patient email, supported languages, care services, payment options, opening hours, and the patient note (English and Japanese together, or neither).

Names, address, and the map pin can let someone move or rename a listing into another clinic, so `requestListingChange` stores them in `listing_change_requests` instead. They are validated with the moderation rules when sent. A moderator approves in the admin app; an address change also needs the moderator to pick the city, because the owner types a free-text address. Approval is a compare-and-set to `approved` first, then the facility update; if the update fails, the request goes back to `pending`.

The owner's role comes from `clinic_memberships`. Staff of a managed listing can see it but not change it.

## Doctors

1. The owner invites a doctor already linked to the facility, by email (`inviteProfessional`). One clinic's invite counts per doctor; another clinic sees "invited by another clinic".
2. When anyone signs in to the clinics app, `listingAccessForContext` (`src/listing/access.ts`) attaches pending clinic and doctor invites that match their verified email, the same way booking invites work.
3. The doctor edits languages, specialties, gender, and their note for patients at once (`updateMyProfessionalProfile`).
4. The doctor sends their 医籍登録番号 and registration year (`submitMyLicense`). Full-width digits are accepted. A moderator checks them in the MHLW 医師等資格確認検索 and marks the license verified or rejected. The number and year are cleared 30 days after the decision, and they are never shown on the site.
5. A name change goes to a moderator (`requestMyProfileChange`), because the name must match the license.

## Bookings stay separate

Booking access needs a `booking_plans` row as well as a membership (`bookingAccessFor` in `src/booking/access.ts`, and the public booking form in `src/booking/target.ts`). Only an admin creates one, with the "Takes bookings" switch in the admin app (`setBookingPlan`) or by inviting a clinic owner there. So an owner who claimed a listing cannot turn on bookings, and billing, by saving booking settings. The migration gave every clinic already set up for bookings a plan.

## Access control in the API

- `ListingAccess` (`src/listing/access.ts`) holds the caller's `sub`, verified email, listing memberships (memberships at facilities with `facility_verifications`), and doctor profile id. It is built once per request.
- Claimant, owner, and doctor resolvers are wrapped in `withAuthenticatedUser`, and the service checks ownership: another person's claim, clinic, or profile reads as not found.
- Moderator resolvers use `withScope(Scope['write:listing_claims'])`; `setBookingPlan` uses `write:clinic_memberships`. `__tests__/resolverScopes.test.ts` lists every field.

## Retention

| Data | Kept until |
| --- | --- |
| Claim document | Deleted on replace or withdraw; otherwise 90 days after the decision; at most 365 days in S3 |
| Draft claim nobody touched | 90 days, then deleted with its document |
| Decided or withdrawn claim row | 2 years after closing |
| Contact code hash | Cleared when the check passes or the claim closes |
| License number and year | 30 days after the decision |
| Change requests (requested values, the requester's `sub`, both notes) | 2 years after the decision, or after creation for a withdrawn one |

## Where the code is

| Area | Files |
| --- | --- |
| API rules | `apps/server/src/listing/*.ts`, `apps/server/docs/listing-claims.md` |
| Storage | `apps/server/src/storage/claimDocumentStorage.ts`, `objectStorage.ts`, `infra/lib/uploadsStack.ts` |
| Purge | `apps/server/src/listing/purge.ts`, `apps/server/src/lambdaPurge.ts` |
| Schema | `apps/server/supabase/migrations/20261218090000_listing_claims.sql`, `apps/server/src/typeDefs/schema.graphql` |
| Clinics app | `pages/claim/`, `pages/profile.vue`, `components/ClinicListingPanel.vue`, `ClinicListingChangeRequest.vue`, `ClinicDoctorsPanel.vue`, `utils/listingQuery.ts`, `utils/listingClaimSteps.ts` |
| Admin app | `components/moderation/ModListingClaim*.vue`, `ModChangeRequest*.vue`, `ModLicenseChecks.vue`, `utils/listingVerification*.ts` |
| Tests | `apps/server/__tests__/listingClaims.test.ts`, the clinics and admin `tests/vitest/unit/` specs, `infra/test/uploadsStack.test.ts` |

## Test clinics

A test clinic lets the team try the dashboard and the claim flow on production without a real clinic. It is a normal facility row with `is_test` set (`20261218100000_test_listings.sql`), and it must be hidden, so search, hubs, the sitemap, and every other public list leave it out. Unlike another hidden clinic, it can be claimed, and `getFacilityById` still reads it, so its claim link and the dashboard work. Its test doctor (`hps.is_test`) is left out of public doctor lists and still read by id.

`apps/server/utils/testClinics.ts` makes and clears them. Each command is a dry-run unless it has `--write`, and production needs `--confirm-production` and the operator role:

```bash
cd apps/server
pnpm db:prod --role operator node --loader ts-node/esm utils/testClinics.ts create --label William --phone +819012345678
pnpm db:prod --role operator node --loader ts-node/esm utils/testClinics.ts create --label William --phone +819012345678 --write --confirm-production
```

| Command | Does |
| --- | --- |
| `create --label <who> --phone <number> [--email <address>] [--website <url>]` | A hidden clinic in Minato named "Find a Doc Test Clinic (label)" with one test doctor. It prints the clinic id, the doctor id, and the claim link. The email gets the contact code and the phone is the number a moderator calls, so use the tester's own. A website on the tester's email domain passes the check by email instead. |
| `reset --facility <id>` | Back to unclaimed: deletes the clinic's claims, owner and staff, verification, change requests, and doctor invites |
| `remove --facility <id>` | Deletes the clinic and its test doctors |

`reset` and `remove` refuse any clinic without `is_test`, and touch only doctors with `is_test`. A claim document uploaded to a test clinic stays in S3 until the 365-day expiry rule. Nothing in the API or the apps can set or clear `is_test`.

To try the booking dashboard too, an admin turns on "Takes bookings" for the test clinic in the admin app.

## Not built yet

- No email or Slack notice when a claim is sent or decided; moderators watch the queue.
- The contact check is an email or a phone call, not SMS.
- An owner of a listing-only clinic cannot invite staff yet; the Team tab is for booking clinics.
- The site does not show a "verified by the clinic" badge yet.
