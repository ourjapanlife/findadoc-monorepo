# Listing claims and doctor profiles

A clinic can manage its own directory listing in the clinics app (`clinics.findadoc.jp`) without
booking. A doctor that a verified clinic invites can manage their own profile. This page is the
rule for who proves what, which edits go live, and what personal data is kept.

## Clinic claims

Anyone signed in may start a claim for a published facility at `/claim`. A claim is a row in
`listing_claims`. One open claim per person per facility. A facility that already has an owner can
still be claimed, and approval adds a second owner. A test clinic (`facilities.is_test`, made by
`utils/testClinics.ts`) is always hidden and is claimable all the same; see the Test clinics
section of `apps/docs/docs/development/listing-verification.md`.

| Step | What the claimant gives | Stored |
| --- | --- | --- |
| 1. Who you are | Full name, job title (院長, 事務長, and so on), and an attestation that they may act for the clinic | `claimant_name`, `claimant_title`, `attested_at` |
| 2. Contact check | Automatic when the verified sign-in email is on the clinic website's domain. Otherwise the claimant has a 6-digit code emailed to the email already on the listing and types it in. Without a listing email, a moderator phones the number on the listing and reads the code instead. | `email_domain_matched`, `contact_code_hash`, `contact_code_emailed_at`, `contact_code_emails`, `contact_verified_at` |
| 3. One document | 保険医療機関指定通知書, a copy of the 診療所開設届, or 履歴事項全部証明書. PDF, JPEG, or PNG, 8 MB at most. | `document_object_key`, `document_kind` |

A claim is `draft` until it has steps 1 and 3; the claimant then sends it and it is `pending`.
Step 2 can finish either before or after sending: the clinics app offers the email once the claim is
sent, a moderator calls only when the email cannot work, and the claimant types the code on the
claim's page. A moderator approves or rejects it in the
admin app (`/claims/{id}`), and can approve only once step 2 has passed. Approval, in one
transaction:

1. sets the claim `approved` (a compare-and-set on `pending`);
2. adds a claimed `owner` row to `clinic_memberships` for the claimant's Auth0 `sub`;
3. writes `facility_verifications` (who, when, which claim).

The contact code is sent only to the listing's own email, never to the claimant's sign-in email,
and is not stored in clear: the API keeps its hash. The email names the claimant and their role, so
whoever reads the clinic's mail knows who asked. A claim gets at most 5 emails, one every 10
minutes. A moderator who calls sees the code in the admin app once. An emailed code and a call code
share one slot, and the newer replaces the older. Five wrong codes lock the step until a new email
or call resets it.

The email and phone that count are the ones on the listing before the claim. A claimant cannot
change them until the claim is approved.

## Booking and listing are separate

`clinic_memberships` is one table for both. A membership at a facility with a `booking_plans` row
gives the booking roles (`FacilityOwner`, `FacilityStaff`) and opens the booking tabs. A
membership at a facility with no booking plan opens only the listing tabs (Listing, and Doctors
for the owner). Admins start a booking plan in the admin app, so an owner who claimed a listing
cannot turn booking on by saving booking settings. The migration gives every facility already set up for booking a plan.

`BookingAccess.memberships` (`src/booking/access.ts`) holds booking clinics only, so every
booking service refuses a listing-only clinic without a change. `ListingAccess.memberships`
(`src/listing/access.ts`) holds every claimed membership at a verified facility, and only the
listing services read it. An admin who invites a clinic member, or turns on `setBookingPlan`, adds
the plan and marks the facility verified. Saved booking settings open the public form only at a
facility with a plan (`settingsForFacility` in `src/booking/target.ts`).

Moderators and admins decide claims, change requests, and licenses with `write:listing_claims`.
Claimants, owners, and doctors need only a signed-in session; each service checks the claim,
clinic, or profile against the caller.

## Listing edits

Only the clinic owner edits the listing.

| Field | Goes |
| --- | --- |
| Phone, website, public email, languages, care services, payment options, opening hours, visitor note, Japanese insurance | Live, through `updateFacilityInTransaction`, with the owner's `sub` in the audit log |
| English name, Japanese name, address, map pin | A `listing_change_requests` row for a moderator. Approval writes it through the same function |

The site is generated, so a live edit shows on the clinic page after the next directory build.

## Doctor profiles

1. The owner of a verified clinic invites a doctor who is linked to that clinic, by email. The
   invite says the clinic vouches that the doctor works there. It is a `professional_accounts`
   row with `invited_email`.
2. The first sign-in whose verified email matches claims it, like a clinic invite.
3. The doctor gives their 医籍登録番号 (registration number, up to 6 digits) and registration
   year. A moderator checks the name, number, and year in the MHLW 医師等資格確認検索
   (`https://licenseif.mhlw.go.jp/search_isei/`) and marks the license `verified` or `rejected`.

A doctor edits spoken languages, specialties, gender, and the note for patients live, once the
account is claimed. Names and the license go to a moderator (`profile_change_requests`). A
verified license is shown as "License checked" in the admin app only, until a later change decides
what the public page shows.

## Personal data and retention

| Data | Kept until |
| --- | --- |
| Claim document | 90 days after the claim is decided or withdrawn, then the object is deleted and the key cleared |
| A draft nobody touched | 90 days, then the row and its document are deleted |
| Claimant name and title | The claim row, 2 years after it is decided |
| Contact code hash | Cleared when the contact step passes or the claim is decided |
| 医籍登録番号 and year | 30 days after the license is decided. `license_verified_at` stays |
| Change requests (the requested values, the requester's `sub`, and both notes) | 2 years after the decision, or after creation for a withdrawn one, then deleted |

The daily purge Lambda (`src/lambdaPurge.ts`) runs these through `src/listing/purge.ts`, apart from the
booking purges, and fails the run when a document could not be deleted. None of these values is
logged. The document is served to moderators only through a short-lived download URL.
