# Booking upload retention

Insurance cards, eligibility certificates (資格確認書), マイナポータル
screenshots of insurance details, and the patient's photo are high-risk under
APPI. They are stored as booking uploads with `sensitivity = identity_document`
and a `retain_until` timestamp.

## My Number

Find a Doc never asks for a My Number card or its 12-digit number. The form
asks which proof of insurance the patient has (`insuranceType`). A patient
whose My Number card is their insurance card (マイナ保険証) is shown how to
send a マイナポータル screenshot of the insurance details instead, and told not
to upload the card, front or back. The clinic confirms insurance with the card
itself (オンライン資格確認). Find a Doc does not connect to オンライン資格確認 or
the マイナポータル API.

## Defaults

| Sensitivity | Default keep | Env override |
|---|---|---|
| `identity_document` | 30 days | `BOOKING_IDENTITY_RETENTION_DAYS` |
| `standard` | 365 days | `BOOKING_STANDARD_RETENTION_DAYS` |
| `medical` | 365 days (same as standard for files) | `BOOKING_STANDARD_RETENTION_DAYS` |

## Answers (#212)

`booking_submissions.answers` holds the patient's name, email, phone, date of
birth, gender, visit reason, and insurance type. The visit reason is special
care-required information (要配慮個人情報). APPI Art. 22 asks us to delete
personal data once it is no longer needed, so one rule covers every answer.
Date of birth is not treated separately.

| When | Answers erased | Env override |
|---|---|---|
| The visit ended, any status (completed, or confirmed and never marked) | 90 days after `ends_at` | `BOOKING_ANSWER_RETENTION_DAYS` |
| Cancelled by either side, or declined | In the transaction that changes the status | — |
| No appointment (for example, the notice failed) | 90 days after `created_date` | `BOOKING_ANSWER_RETENTION_DAYS` |

Erasing sets `answers` to `{}` and `answers_purged_at` to now. A `CHECK`
keeps a purged row empty.

## Cancel and decline notes (#236)

`booking_appointments.status_reason` is free text. Staff write it on a decline
or cancel (`updateAppointmentStatus`), and the patient writes it on a cancel
from the manage link (`cancelBookingByToken`). A patient's note can name a
symptom or a person. The clinic still needs to read why, so the call that
writes the note does not clear it. The daily purge clears it on the first of:

| When | Note cleared |
|---|---|
| The visit ended | 90 days after `ends_at` (the answer clock above) |
| Cancelled or declined | 90 days after `status_changed_at` |

Clearing sets `status_reason` to null and `status_reason_purged_at` to now. A
`CHECK` keeps a cleared note empty. `status`, `status_changed_at`, and
`cancelled_by` stay: they are not free text. The staff request page then says
"Note removed after the retention period" (`statusReasonPurgedAt` on
`BookingSubmissionDetail`). The patient's manage link never shows the note.
Both days follow `BOOKING_ANSWER_RETENTION_DAYS`.

What stays for disputes and counts: the request id, clinic, form id and
version, locale, requested languages, the appointment times and status, who
cancelled, the consent time, and timestamps. No patient answers. The open
request cap reads the email from `answers`; there is no other copy of it.

The clinic copies what it needs into its own chart. The 5-year medical record
duty (医師法24条) is the clinic's, not Find a Doc's.

After erasure, the staff request page says the answers were removed instead
of showing empty rows (`answersPurgedAt` on `BookingSubmissionDetail`). The
patient's manage link shows the clinic, time, and status, and never showed
answers.

Version 4 of the online consult form (`showcase-intake-v1`) adds more answers to
`booking_submissions.answers`: `addressInJapan` and `backupContactHandle`
(personal data), and `pastIllnesses` (medical, next to `reason`). They are
erased with the rest of the row under the rule above. The form still stays on
the preview showcase clinic: `updateBookingSettings` refuses
it for a clinic owner unless the clinic site is on `preview`, the clinic already
offers it, or that owner is also an admin, and `BookingSettings.offerableFormDefinitionIds` leaves it out of
that owner's settings panel. None of them is logged.

## Purge

On AWS, `findadoc-booking-purge` (`apps/server/src/lambdaPurge.ts`) runs the
write purge at 03:00 JST every day. An EventBridge rule in `FindadocApi`
invokes it. It runs in the VPC as `findadoc_api`, like the API, and may only
`s3:DeleteObject` under `uploads/booking/*`. Each run erases the answers that
are past the rule above (`src/booking/answerPurge.ts`), clears cancel and
decline notes past their rule, clears submission notes past `retain_until`
(`submission-retention.md`), and, for uploads:

- deletes the object of every upload past `retain_until`, sets `purged_at`,
  replaces `object_key` with the marker `purged/{id}`, which no storage call
  fetches, and clears `file_name`, which can name the patient;
- deletes uploads that were never attached to a submission and are older than
  one day, object and row;
- deletes SMS codes a day after they were sent (`booking_sms_verifications`,
  `src/booking/smsVerification.ts`), used or not, with the phone number each
  one went to (`booking-sms.md`);
- deletes patient notices three days after they were written
  (`booking_patient_notices`, `src/booking/patientNotices.ts`), sent or not;
- logs one line of counts (`type = "bookingPurge"`: `scanned`, `purged`,
  `unclaimed`, `unclaimedDeleted`, `failed`, `overdue`, `answersDue`,
  `answersErased`, `reasonsCleared`, `answersOverdue`, `smsCodesDeleted`,
  `patientNoticesDeleted`). It never logs an
  upload id, object key, file name, answer, or error message. The key holds
  the patient's file name, and an S3 error can repeat it. The submission
  notes purge logs its own line (`submissionNotesPurge`).

A failed upload does not stop the run. If any upload failed, an upload is
still past `retain_until` when the run ends (`overdue`), or a submission still
holds answers past the rule (`answersOverdue`), the function throws.
That error posts `findadoc-booking-purge-failed` to Slack `#alerts`. The
alarm returns to OK after 25 hours without an error. To run it now:

```bash
aws lambda invoke --function-name findadoc-booking-purge out.json && cat out.json
```

By hand, against the database in your environment. The script runs the
upload purge and the answer erase. Dry-run (default):

```bash
pnpm --filter @findadoc/server purge:booking-uploads
```

Write:

```bash
pnpm --filter @findadoc/server purge:booking-uploads:write
```

## When the visit is cancelled or declined

A cancelled visit (by the clinic or the patient) or a declined request will
not happen, so its files are not needed. In the same call that changes the
status, `src/booking/uploadPurge.ts` moves each file's `retain_until` to now
and deletes it the same way the daily purge does. A file that call cannot
delete is still past `retain_until`, so the next daily run takes it. A
completed visit keeps its files until `retain_until`. The same status change
erases the answers in its own transaction (see Answers above).

The patient still hears about it. The status transaction also writes the
email and the text the patient is owed to `booking_patient_notices`: the
address or number, and the rendered message with the clinic's note. The API
sends them after the commit and deletes each row it sent. A failed one waits
1, 2, 4 … minutes, at most an hour, and an EventBridge rule
(`findadoc-patient-notices-retry`, every five minutes) has the API function
try again. After eight tries the row is deleted and
`findadoc-patient-notice-given-up` posts to `#alerts`, with the booking id and
the channel only. Every status change, a patient's cancel included, deletes
the booking's notices still waiting in its own transaction. A send holds its
row's lock, so a status change during a send waits for it. Each row names the
appointment status it reports, and a row whose appointment has another status
when it is sent is deleted unsent. So a late
confirmation never follows a cancellation. While `SMS_ENABLED` is off, texts
wait without using a try. Any row left is deleted by the daily purge three
days after it was written.

## Preview and download

Staff never receive identity file bytes inline in GraphQL list payloads.
They use `bookingUploadDownloadUrl` for a short-lived GET (5 minutes) while
the object still exists. `disposition: INLINE` (the default) opens it in the
browser; the dashboard shows photos at their own aspect ratio, and Preview
opens the file in a new tab. `ATTACHMENT` answers with
`Content-Disposition: attachment`, so Download saves a copy. Each URL is
logged with the upload id, facility, disposition, and the Auth0 `sub` that
asked, never the file name. Locally, `GET /dev-uploads/*` serves the file.

A downloaded copy is outside Find a Doc. The clinic is the handler of that
copy under APPI and must keep it safe and delete it when it is no longer
needed; the dashboard says so under the files. An individual number (My
Number) must not be collected or kept from a card photo.

## Dashboard

Booking submissions appear as a read-only table on the clinic dashboard. Answers and metadata are visible until the answers
are erased; files stay behind the download mutation. There is no edit path for
patient answers.

## Auth

The booking form lives in the book app at `book.findadoc.jp/{facilityId}`. Open slots,
upload, and submit need no sign-in. A signed-out visitor is the anonymous user
role, which includes `create:bookings`. While clinic landings are in preview,
the page itself needs the `?preview=1` cookie (see booking-showcase.md); the
API endpoints do not check it.

Requests, file download, and the calendar are on the clinic dashboard
(`clinics.findadoc.jp/{facilityId}`, `apps/clinics`) and need a signed-in clinic member: a claimed
owner or staff row in `clinic_memberships` for that clinic (#192). Being an admin
does not open them (booking-access.md).
