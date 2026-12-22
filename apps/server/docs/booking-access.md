# Booking access, lifecycle, and forms

To demo or test the whole flow, see [booking-showcase.md](./booking-showcase.md).

Booking is keyed by the directory facility (`facilities.id`). A hosted clinic
page (`clinic_sites`) is optional branding.

## Who sees what

| Who | How | Can |
|---|---|---|
| Admin | `write:clinic_memberships` scope | Set up any clinic's account: list the clinics, invite and remove owners and staff, turn interpretation on or off. No bookings. |
| Clinic owner | `Role.FacilityOwner`, from `clinic_memberships.role = 'owner'` | That clinic's requests, calendar, export, settings, payment, interpreters, and staff. |
| Clinic staff | `Role.FacilityStaff`, from `clinic_memberships.role = 'staff'` | That clinic's requests, calendar, and export. |
| Patient | Private token from the confirmation email | Their own booking: view and cancel. |

Admin and clinic member are separate, and the code keeps their names apart:

- **Clinic member** means a claimed owner or staff row for that clinic:
  `isClinicMember` and `isClinicOwner` in `src/booking/access.ts`, and
  `BookingClinic.role` in the API.
- **Admin** means the `write:clinic_memberships` scope: `BookingAccess.isAdmin`
  and `BookingClinic.isAdmin`. It never implies membership.

Where both may do something, such as listing a clinic's members, the code says
`isAdmin || isClinicOwner(...)` instead of hiding it behind one name.

Booking left preview in #192. Only a clinic member opens a clinic's
bookings, appointments, intake answers, uploads, calendar, and settings. An
admin who is not a member of the clinic gets `UNAUTHORIZED` (403) from every
one of those resolvers, and the services return nothing for them. An admin sets up a clinic's
account in the admin app (`/clinics/{facilityId}`), not on the clinic's dashboard: `bookingClinic`
(with `role: null`, `isAdmin: true`, and a `requestedCount` of 0), `bookingSettings` (durations,
forms, languages, interpretation, and SMS, never a patient answer), `clinicMembers`,
`inviteClinicMember`, `removeClinicMember`, `setBookingInterpretation`, and `setBookingSms`.
`bookingClinics` lists every clinic set up for booking for the admin app's list. On the site, an
admin who is not a member of a clinic sees no tab on its dashboard; the owner's Team tab invites
and removes staff only.

An admin who needs to see a clinic's bookings, for a demo or for support the
clinic asked for, invites their own email to that clinic. The membership is a
row the clinic's owner can see on the Team tab, and that an admin removes in the admin app. Locally, use the
same invite, or `pnpm --filter @findadoc/server e2e:clinic-owner <auth0 sub> <facility id>`
(see [booking-showcase.md](./booking-showcase.md)).

The old every-clinic scopes `read:bookings` and `write:clinic_availability` are
gone. `getEffectiveScopes` in `src/auth.ts` drops them if an Auth0 token still
names them, and removes `write:clinic_memberships` from anyone who is not an
admin (or a Dev off production). Moderators manage the directory and have no
booking access. Do not give them any of these scopes.

### Owner and staff roles

The API derives `FacilityOwner` and `FacilityStaff` on every request from the
user's claimed `clinic_memberships` rows (`src/booking/facilityRoles.ts`). They
do not come from Auth0. `buildUserContext` drops them from the token, and
`getEffectiveScopes` drops the own-clinic scopes the token names. No Auth0
Action or Management API change is needed. An invite counts on the request
after it is claimed, and a removed member loses the role on their next request.

| Scope | Owner | Staff | Resolvers |
|---|---|---|---|
| `read:own_clinic_bookings` | yes | yes | clinic, requests, appointments, uploads, settings read, export |
| `write:own_clinic_bookings` | yes | yes | appointment status |
| `write:own_clinic_availability` | yes | yes | weekly hours, windows, closures, doctors |
| `write:own_clinic_settings` | yes | no | booking settings |
| `write:own_clinic_memberships` | yes | no | members, invite, remove |

Clinic resolvers use `withClinicScope`. Booking reads and writes take only the
own-clinic scope. The account set-up resolvers listed above also accept the
admin's `write:clinic_memberships`. A role does not name a clinic, so every service
still checks the facility through `src/booking/access.ts`. Another clinic's
booking reads as missing. `myBookingClinics` needs only a signed-in session: it
claims invites and returns an empty list to someone with no clinic.
`currentUserAccess` returns the derived roles; the admin app's session gate reads its effective scopes.

### Invites

An admin (any role) or an owner (staff only) invites an email for a facility. The
first sign-in whose **verified** email matches claims the row and stores the
Auth0 `sub`. The API reads the email from namespaced access-token claims, so
an Auth0 post-login Action must add them:

```js
exports.onExecutePostLogin = async (event, api) => {
  api.accessToken.setCustomClaim('https://findadoc.jp/email', event.user.email)
  api.accessToken.setCustomClaim('https://findadoc.jp/email_verified', event.user.email_verified === true)
}
```

Without those claims no invite is claimed and a clinic member sees no clinics.

## Open times

Open starts are, for one clinic:

1. weekly hours (`clinic_weekly_hours`), set in Dashboard → Settings in Japan
   time: ISO weekday (1 Monday, 7 Sunday) and minutes after midnight JST, on
   30-minute boundaries, ending by midnight;
2. plus painted extra windows (`clinic_availability_windows`);
3. minus closures (`clinic_availability_closures`): a holiday, a day off, or
   one weekly block staff closed on the calendar;
4. minus `requested`, `pending_payment`, and `confirmed` appointments.

Each weekly block has a repeat (#203): every week (the default), every 2 to 12
weeks from an anchor date on the block's weekday (the block opens on the anchor
and every Nth week after it, never before), or the 1st, 2nd, 3rd, 4th, or last
weekday of each month. A block may also have a first and a last Japan day,
inclusive. `cleanHoursRepeat` and `hoursRepeatAppliesOn` in `@findadoc/utils`
hold the rule, so the API and the dashboard calendar agree on the days. The
service drops the fields a repeat does not use, and the table's `CHECK`
constraints refuse the rest. Interpreter hours stay every week.

Japan has no daylight saving time, so a weekly block is always the same UTC
range. `src/booking/schedule.ts` does the arithmetic. Saving weekly hours
replaces the whole week and joins blocks that overlap or touch and repeat the
same way. Blocks that repeat differently stay apart. A closure does
not touch an appointment already inside it; staff cancel that one themselves.
Submit still takes the clinic's advisory lock and re-reads open starts inside
it.

### Doctors

Each doctor linked to the facility (`hps_facilities`) may have a schedule of
their own: weekly hours and windows with their `practitioner_id`. Rows without
one are the clinic's schedule. A clinic-wide closure closes every doctor; a
doctor's closure closes only them. An appointment holds time on one schedule
(`booking_appointments.practitioner_id`), so two doctors can each see a
patient at 10:00. A doctor with no rows of their own books on clinic time, and
naming them is a preference the clinic sees on the request.

The Book page lists the clinic's doctors and languages
(`BookingForm.practitioners`, `BookingForm.languages`). The patient picks the
languages they need and a doctor or "any doctor". Only doctors who speak every
chosen language are listed, unless an interpreter covers the rest (see
Interpretation below). "Any doctor" searches each matching doctor's
schedule, then clinic time when the clinic covers those languages
(`facilities.supported_languages`, or a doctor on clinic time who speaks them
all). Submit takes the first schedule that still has the start free, inside the
lock, and stores the doctor on the request and the languages in
`booking_submissions.spoken_languages`. `src/booking/practitioners.ts` holds
these rules.

Staff pick the schedule they edit (whole clinic or one doctor) in Settings →
Weekly hours and on the calendar.

On the calendar, a click on a weekly block closes that one occurrence. In
**Close time** mode, a drag closes a range and the all-day row closes whole
Japan days. A click on a closed range reopens it. Every change offers Undo.

### Interpretation

A clinic can book visits in languages its doctors do not speak, through
interpreters with their own languages, hours, and capacity (#205). Admins turn
it on; owners describe the interpreters. `booking-interpretation.md` has the
data model, the matching rules, and examples.

## Appointment lifecycle

```
requested ─────────confirm──▶ confirmed ──complete──▶ completed
pending_payment ───confirm──▶     │
      ▲                           │
      └────────mark unpaid────────┤
requested or pending_payment      │
    ├──decline──▶ declined        │
    └──cancel───▶ cancelled ◀─────┴──cancel (staff or patient)
```

A submit starts as `requested`, or as `pending_payment` on a form that asks for
a payment method (online consult v2 §3.2, `initialAppointmentStatus` in
`src/booking/formDefinitions.ts`). Staff confirm a `pending_payment` visit once
the clinic has the payment, and may move a confirmed visit back to
`pending_payment`. That move sends the patient no email.

`requested`, `pending_payment`, and `confirmed` hold the slot. Every change is a
compare-and-set on the current status. The patient may cancel until the visit
starts. Each other change emails the other side. The dashboard badge counts
`requested` and `pending_payment`.

### Payment settings and the pending-payment email

`booking_payment_settings` holds one row per facility (online consult v2 §3.3):
card mode (`fixed_link` or `sent_by_staff`), an https card link (required for
`fixed_link`), five bank fields, a PayPay QR object key, and the fee in whole
yen (null leaves it out). It is separate from `booking_settings`, so the
durations form never overwrites it. `bookingPaymentSettings` takes the read
scopes and `isClinicMember`; `updateBookingPaymentSettings` and
`createPaymentQrUploadUrl` take the owner settings scopes and
`isClinicOwner`, so staff read but do not change it. The facility delete
removes the row. It is clinic data, closed to the db:prod roles like every new
table, and never logged.

The QR is a presigned PUT under `uploads/clinic/{facilityId}/paypay/{uuid}.{ext}`.
The API signs PNG, JPEG, or WebP up to 1 MB, and on save reads the object again:
the key must be that facility's, at most 1 MB, and its first bytes must match
the type in the key. The patient purge only covers `uploads/booking/`. The API
role cannot delete objects, so a replaced or removed QR stays in the bucket.

A submit that starts as `pending_payment` sends the patient the pending-payment
email instead of the plain receipt, in the form locale
(`src/booking/paymentEmail.ts`, copy in `paymentEmailCopy.ts`). It names the
chosen method, which is the one patient answer a patient email carries: a fixed
label, never free text. It gives the fee when set, then instructions for that
method only: the card link or "the clinic will email you a link", the bank
details as a fixed Japanese block in every language, or the QR as an inline
`cid:` image (SES `Attachments` with `ContentDisposition: INLINE`). A method
whose setting is missing says the clinic will send payment instructions.

Without `SES_FROM_ADDRESS`, outside production and tests, each email is also
written to `apps/server/.email-previews/{time}-{bookingId}-{random}/` as
`index.html` (the `cid:` images point at files beside it) and `body.txt`.
The folder is gitignored and holds the message, so it never runs on AWS.

### Export

Owners and staff download their own clinic's bookings from the Export tab
(#207), the same people who read its requests. `bookingExportColumns` lists the
columns and `bookingSubmissionsExport` returns the file. Both take the
`read:own_clinic_bookings` scope, and the service checks `isClinicMember`, so an
admin who is not a member of the clinic gets not found (#192).

- **Columns.** Request columns (id, status, requested at, appointment start and
  end in Japan time, length, doctor, languages, and whether a document was
  provided), then one column per answer field of the forms the clinic offers or
  its requests used. File fields are never a column, and the file bytes are
  never read. Answer fields with `sensitivity: medical` are their own group,
  unchecked until the clinic ticks them.
- **Period.** Whole Japan days of appointment start, both ends inclusive, or all
  time. A request with no appointment time is in an all-time export only.
- **Purged data.** A request whose answers were purged (#212) has blank answer
  columns. An upload with `purged_at` does not count as a document provided.
- **Labels.** The API has no site translations, so the site sends the text for
  the heading and value keys of the chosen columns. A missing heading prints the
  column id, and a missing value prints the stored value.
- **File.** The API builds a CSV (UTF-8 with a byte order mark, every cell
  quoted, a cell that starts with `=`, `+`, `-`, `@`, tab, or carriage return
  gets a leading apostrophe) or an `.xlsx` whose text cells are inline strings,
  so Excel never runs one as a formula. One file holds at most 1000 requests,
  newest visit first, with `truncated` when more matched, and at most 3 MiB
  before base64 (`EXPORT_TOO_LARGE`), because Lambda answers at most 6 MB.
  Nothing is stored.
- **Log.** Each export logs `bookingExport` with the facility id, the format,
  the period, the column ids, the row count, `truncated`, the byte size, and
  the actor's sub. Never a patient field.

The patient token is 32 random bytes in the URL fragment of
the book app's `/manage#{token}`, so it is never in a server or CDN log. Only its sha256
is stored (`booking_submissions.cancel_token_hash`).

## Only visitors in Japan

Booking is offered only to people who are in Japan now (#173). A request
carries health information and identity documents, and keeping booking to
visitors in Japan keeps it under the APPI rather than the GDPR's rules for
special-category data. The directory, clinic pages, and the patient's manage
link (`patientBooking`, `cancelBookingByToken`) stay open everywhere.

`src/booking/region.ts` reads the viewer's country from CloudFront's
`CloudFront-Viewer-Country`. The edge function copies it to
`x-findadoc-viewer-country`, and `viewerCountryFrom` trusts it only with the
edge secret, as `clientIpFrom` does for the address. `submitBooking` and
`createBookingUploadUrl` refuse anything but `JP`, including a missing
country, with `BOOKING_REGION_UNAVAILABLE` (HTTP 403). The `bookingAvailable`
query gives the Book page the same answer, and the page shows a notice with
the clinic's contact details instead of the form. Local development and tests
have no CloudFront, so they skip the check.

A VPN changes the country, so the patient also ticks "I am currently in
Japan". A second box consents to Find a Doc, Japan collecting the health
information in the form (current symptoms and past illnesses or chronic
conditions) and providing it to the clinic to arrange the consultation. The
clinic is the only named recipient. `submitBooking` requires both
(`confirmedInJapan`, `healthDataConsent`) and stores the consent time in
`booking_submissions.health_data_consented_at`.

The server also stores which wording the patient saw in
`booking_submissions.consent_text_version`. It stamps
`CURRENT_CONSENT_TEXT_VERSION` from `src/booking/consentText.ts`; the client
does not send it. Each version is frozen in English and Japanese in
[`docs/consent-text/`](consent-text/README.md), and
`__tests__/consentText.test.ts` fails when `bookingPage.healthDataConsent` in
`en.json` or `ja.json` differs from the current copy. New wording is a new
file and a new version, never an edit to a shipped one. Requests sent before
versions were stored have a null version; a consent time places them under
the #173 wording (`2026-10-30`).

## Limits on the signed-out endpoints

The intake form and the patient link work without a session, so
`src/booking/rateLimits.ts` limits them per client address (`clientIpFrom`):

| Budget | Calls | Per address |
|---|---|---|
| `upload` | `createBookingUploadUrl` | 20 an hour |
| `submit` | `submitBooking` | 10 an hour |
| `token` | `patientBooking`, `cancelBookingByToken` | 30 every 10 minutes |

A refused call answers `TOO_MANY_REQUESTS` and is not counted. The counts are
in memory, one set per API instance, like the Maps lookup budget. They are
generous because one mobile-carrier address can be many people.

One email may hold 3 upcoming `requested` or `pending_payment` appointments at one clinic
(`MAX_OPEN_REQUESTS_PER_EMAIL`, case-insensitive). A fourth answers
`OPEN_REQUEST_LIMIT` until the clinic answers one, or one ends or is
cancelled. The count runs inside the clinic's booking lock.

An upload URL that is never submitted leaves an unclaimed row. The daily
purge deletes it and its object after 24 hours (booking-retention.md), so one
address can leave at most a day of upload budget behind.

## Forms

`src/booking/formDefinitions.ts` holds every form type. A clinic offers one or
more through `booking_settings.form_definition_ids`; the first is its default.
`?form=` on the Book URL picks another form the clinic offers. Submit and
upload reject a form the clinic does not offer. A later clinic-authored form
only needs to return the same `FormSource` shape from `formSourceById`.

## Dashboard

`/{facilityId}` in Find a Doc for Clinics (`clinics.findadoc.jp`, `apps/clinics`).
The site's old `/clinic-dashboard/{facilityId}` answers with a 301 there, and a
clinic hostname's `/dashboard` redirects there too, because the Auth0 session
lives on one origin. Booking emails link to it (`clinicDashboardUrl`).
