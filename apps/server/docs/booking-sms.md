# Booking SMS

A clinic's patients may ask for text messages as well as email. This page covers how texts are sent and how to turn them on.

## What is sent

- **Receipt**: the clinic name, "We received your request", the visit time in Japan time, and the private manage link (`patientRequestSms` in `src/booking/smsCopy.ts`).
- **Payment needed**: a visit that starts `pending_payment` gets this in place of the receipt: the clinic name, "Payment needed to confirm your appointment", the time, the chosen method's label, and the manage link (`patientPendingPaymentSms`). The manage page shows the payment instructions while the visit waits for payment (`PatientBookingView.payment`, from `src/booking/patientPayment.ts`): the fee, the card link, the bank account in Japanese, or the PayPay QR, as the pending-payment email gives them. So a patient who booked with SMS and no email can still pay.
- **Confirmed, declined, or cancelled by the clinic**: the clinic name, the status, the time, and the clinic's note when it left one (`patientStatusSms`). It goes through the patient notice outbox, with the email: written in the status change, sent after it, and retried when SNS refuses it (`booking-retention.md`, When the visit is cancelled or declined).

Texts reuse the patient email copy (`PATIENT_COPY`), in the locale the patient booked in. Like the emails, they carry no patient answer. A patient who gave an email gets both. A request counts as `notified` once either message is sent.

Only patients who ticked SMS (`booking_submissions.sms_opt_in`) get texts. A patient who ticks SMS must give a number that can take one (`toSmsE164` in `src/booking/smsPhone.ts`, on the full libphonenumber metadata): a Japanese mobile, with or without +81, or an overseas mobile written with its country code. A landline, an 050 IP phone, or a toll-free number is refused with `SMS_PHONE_NOT_MOBILE`, before the request is stored. An SMS request stores its phone answer in E.164, the number texted.

## Confirming the number

Texts go only to a number the patient proved is theirs. A wrong number would otherwise get the manage link, which shows the clinic and time and can cancel the visit.

1. On the last step, a patient who ticked SMS presses **Text me a code**. The Book page calls `requestBookingSmsCode` with the phone answer.
2. The API texts six digits to that number in E.164 (`smsCodeText`). The text names no clinic and has no link. It stores a row in `booking_sms_verifications` with the number, the clinic, and only a hash of the code (`src/booking/smsVerification.ts`), and returns the row id.
3. The patient types the code. `submitBooking` takes `smsVerificationId` and `smsCode` and stores the request only when the code is right for that clinic and that number (`smsCodeRefusal` in `src/services/bookingSmsCodeService.ts`). It marks the code used in the booking transaction, so a code makes one request. A request refused for another reason, such as a taken time, leaves the code for another try.

A code lasts 10 minutes (`SMS_CODE_TTL_MINUTES`; the text says 10, so change both together) and takes 5 tries (`MAX_SMS_CODE_ATTEMPTS`); every check counts one. A missing code is `SMS_CODE_REQUIRED`, a wrong one `SMS_CODE_INVALID`, and one past its time, out of tries, or used `SMS_CODE_EXPIRED`, which sends the patient back to **Text me a code**. A text SNS refused is `SMS_CODE_NOT_SENT`. Full-width digits count as the same code. The daily purge deletes every code a day after it was made (`booking-retention.md`). No log has the code, the number, or the verification row's contents.

## Limits

Every text costs money, and texts to foreign numbers are what SMS pumping fraud abuses. Foreign phones are allowed because many patients in Japan have one, so the limits sit on volume instead:

- Booking is for viewers in Japan only (`booking/region.ts`).
- Each IP address may ask for 5 codes an hour (`smsCode` in `booking/rateLimits.ts`) and submit 3 SMS bookings an hour (`smsSubmit`), on top of the 10 bookings an hour every submit gets. These counts are kept per API instance. Past them the API answers `SMS_LIMIT_REACHED`.
- One phone number may be sent 3 codes an hour, at any clinic (`MAX_SMS_CODES_PER_PHONE_PER_HOUR`), and may hold 3 open SMS requests at one clinic (`MAX_OPEN_SMS_REQUESTS_PER_PHONE`). Both compare the number in E.164, however it is written.
- Across every clinic, at most 30 codes an hour and 200 a day (`SMS_REQUESTS_PER_HOUR`, `SMS_REQUESTS_PER_DAY`). Every SMS booking starts with a code, so this caps SMS bookings started. They are counted in the database under one shared lock. Past that, the API refuses with `SMS_LIMIT_REACHED` and logs `SMS request budget reached`. The Book page asks the patient to untick SMS and give an email.
- The SNS monthly spend limit stops SMS within minutes of being crossed. Texts sent in those minutes can still go over it, so watch SMS spend in the SNS console.

Raise the hourly and daily caps when real use gets near them.

## How it is sent

`src/sms/snsSmsClient.ts` publishes straight to the phone number with Amazon SNS, as `Transactional`, over the dual-stack endpoint `sns.{region}.api.aws`. The API VPC has no IPv4 NAT.

| Setting | Where | What it does |
| --- | --- | --- |
| `SMS_ENABLED` | `apps/server/.env.prod` | `true` lets admins turn SMS on for a clinic and lets patients choose it. `false` hides SMS everywhere and sends nothing. A status text for a patient who chose SMS earlier is still queued, and waits in the outbox until SMS is on again or the purge removes it after 72 hours. |
| `SMS_REGION` | Set by `FindadocApi` | The SNS region. Unset (local, CI) logs `Booking SMS logged` instead of sending. |
| `SMS_SENDER_ROLE_ARN` | Set by `FindadocApi` | The role the API assumes to text a patient. Unset uses the default credentials. |
| `SMS_SENDER_ID` | Optional, on the API function | An alphanumeric sender ID, for a country that allows one. Leave it unset for Japan. |

Only `findadoc-booking-sms-sender` can text a patient (`SmsSenderRole`, `infra/lib/smsPublishPolicy.ts`). It holds `sns:Publish` outside every SNS ARN (`NotResource: arn:aws:sns:*:*:*`) in the API's region. A publish to a phone number names no ARN, so it is allowed; a topic or a push endpoint is an SNS ARN, so it is not. It trusts the API role alone, which may assume it and holds no SNS publish of its own; the submissions topic keeps the API role's own grant. The API assumes it through STS's dual-stack endpoint `sts.{region}.api.aws`, for an hour at a time, and its sessions show in CloudTrail as `booking-sms`. To stop every text at the AWS level, remove the trust or the policy from that role. Check both roles in the IAM policy simulator after a change: a direct SMS publish allowed for the sender and denied for the API role, a publish to a topic denied for the sender. The `findadoc-booking-sms-failed` alarm fires when SNS refuses a text.

## Turning it on

These are account settings in SNS (Tokyo, `ap-northeast-1`). CDK does not manage them.

1. **Leave the SMS sandbox.** A new account can only text numbers it has verified. In the SNS console, open **Text messaging (SMS)** and request production access. That opens a support case.
2. **Raise the monthly spend limit.** The default is USD 1, which runs out after a few texts. Ask for the limit in the same case, then set it under **Text messaging preferences**. Each text costs about USD 0.08 to a Japanese number. A Japanese text with a link is two or three segments, and each segment is charged.
3. **Set the default message type to Transactional** in the same preferences. The API also sends it on every message.
4. **Check the privacy policy.** Section 2 of `privacyPage` says what is texted, section 4 that delivery can pass outside Japan, and section 5 how long codes are kept. It must be live, with a person's sign-off on the wording, before the first real text.
5. Deploy, then set `SMS_ENABLED=true` in `apps/server/.env.prod` and deploy again.
6. An admin turns SMS on per clinic in the admin app (`/clinics/{facilityId}`). Owners see it read-only, because it is meant to be a paid add-on (`canChangeSms` in `src/booking/sms.ts`).

Test with your own mobile on the showcase clinic before you tell a clinic it is on.

## Turning it off and rolling back

To stop texts, set `SMS_ENABLED=false` and deploy. Queued status texts wait in the outbox, and the API's purge still deletes codes after a day and notices after three days. A text is deleted unsent three days after it was queued, not three days after SMS went off, so a text queued before the pause has less time. Turn SMS back on before the oldest queued text is three days old. A patient whose visit was cancelled or declined while SMS was off has no answers left, so that text is the only way to reach them, and nobody can read the outbox to call them instead: the operator roles are closed to booking tables. Keeping the number longer would break the retention rule, so a pause longer than three days loses those texts.

An admin can turn SMS off for one clinic (`setBookingSms` with `offersSms: false`) even while `SMS_ENABLED` is `false`. Turning it on needs SMS on.

Fix forward rather than rolling the API back past this change. The tables `booking_sms_verifications` and `booking_patient_notices` stay, because migrations only go forward, but the purge that empties them and the retry that sends notices are in this code. An older API leaves phone numbers, email addresses, and clinic notes in them with no cleanup.

An older API also cannot text, and writes no outbox row. When its staff decline or cancel a visit, it erases the answers and emails the patient only if there is an email, so a patient who asked for SMS only gets nothing, and this code cannot send it later: the number went with the answers. When its staff confirm a visit, the answers stay until the answer purge, so the clinic can still find the number on the request page and call. So once any clinic offers SMS, a rollback is not safe until these steps are done:

1. Set `SMS_ENABLED=false` on this code and deploy, so no new SMS request is made and no text is sent. Then wait ten minutes, two retry runs, so no send that started before is still going when the older API comes up. Both versions run for a moment during a deploy, and a text that is already with the provider cannot be taken back.
2. Ask each clinic not to decline or cancel an SMS-only visit in the dashboard until this code is back, but to call the patient. A confirmed visit can be changed, and the clinic calls that patient with the number on the request page.
3. Bring this code back and set `SMS_ENABLED=true` before the oldest queued text is three days old. The clock starts when each text was queued, so one queued before step 1 runs out first.
4. When this code is back, the sender drops a queued notice whose appointment has changed status since it was written. It compares `status_changed_at` as well as the status, so a change and back again (confirmed, pending payment, confirmed) also drops it. The purge deletes the rest by age.

A status text goes only to a request that confirmed its number with a code (`booking_submissions.sms_verified_at`). An opt-in stored without a code never gets one.

## Logging

A text holds the clinic's name and the patient's private manage link, or a code, so no log has the text, the number, the link, or the code, in any environment. `Booking SMS logged` and `Booking SMS failed` carry the booking id (the verification id, for a code) and the text's length only. A local run (not production, not tests) writes each text to `apps/server/.email-previews/<time>-<bookingId>-…-sms/body.txt`, which is gitignored, so you can follow the manage link. Booking emails follow the same rule: `Booking email logged` has no subject or body, and the local preview has both.
