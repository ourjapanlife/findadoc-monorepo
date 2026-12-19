# Booking SMS

A clinic's patients may ask for text messages as well as email. This page covers how texts are sent and how to turn them on.

## What is sent

- **Receipt**: the clinic name, "We received your request", the visit time in Japan time, and the private manage link (`patientRequestSms` in `src/booking/smsCopy.ts`).
- **Confirmed, declined, or cancelled by the clinic**: the clinic name, the status, the time, and the clinic's note when it left one (`patientStatusSms`).

Texts reuse the patient email copy (`PATIENT_COPY`), in the locale the patient booked in. Like the emails, they carry no patient answer. A patient who gave an email gets both. A request counts as `notified` once either message is sent.

Only patients who ticked SMS (`booking_submissions.sms_opt_in`) get texts. A patient who ticks SMS must give a number that can take one (`toSmsE164` in `src/booking/smsPhone.ts`, on the full libphonenumber metadata): a Japanese mobile, with or without +81, or an overseas mobile written with its country code. A landline, an 050 IP phone, or a toll-free number is refused with `SMS_PHONE_NOT_MOBILE`, before the request is stored. An SMS request stores its phone answer in E.164, the number texted.

## Limits

Every text costs money, and texts to foreign numbers are what SMS pumping fraud abuses. Foreign phones are allowed because many patients in Japan have one, so the limits sit on volume instead:

- Booking is for viewers in Japan only (`booking/region.ts`).
- Each IP address may submit 3 SMS bookings an hour (`smsSubmit` in `booking/rateLimits.ts`), on top of the 10 bookings an hour every submit gets. These counts are kept per API instance. Past it the API answers `SMS_LIMIT_REACHED`.
- One phone number may hold 3 open SMS requests at one clinic (`MAX_OPEN_SMS_REQUESTS_PER_PHONE`), however the number is written (it is compared in E.164).
- Across every clinic, at most 30 SMS bookings an hour and 200 a day (`SMS_REQUESTS_PER_HOUR`, `SMS_REQUESTS_PER_DAY`), counted in the database under one shared lock. Past that, the API refuses SMS with `SMS_LIMIT_REACHED` and logs `SMS request budget reached`. The Book page asks the patient to untick SMS and give an email.
- The SNS monthly spend limit stops SMS within minutes of being crossed. Texts sent in those minutes can still go over it, so watch SMS spend in the SNS console.

Raise the hourly and daily caps when real use gets near them.

## How it is sent

`src/sms/snsSmsClient.ts` publishes straight to the phone number with Amazon SNS, as `Transactional`, over the dual-stack endpoint `sns.{region}.api.aws`. The API VPC has no IPv4 NAT.

| Setting | Where | What it does |
| --- | --- | --- |
| `SMS_ENABLED` | `apps/server/.env.prod` | `true` lets admins turn SMS on for a clinic and lets patients choose it. `false` hides SMS everywhere and sends nothing. |
| `SMS_REGION` | Set by `FindadocApi` | The SNS region. Unset (local, CI) logs `Booking SMS logged` instead of sending. |
| `SMS_SENDER_ID` | Optional, on the API function | An alphanumeric sender ID, for a country that allows one. Leave it unset for Japan. |

`FindadocApi` grants the API Lambda `sns:Publish` on `*`, because SNS checks a publish to a phone number against no ARN. The `findadoc-booking-sms-failed` alarm fires when SNS refuses a text.

## Turning it on

These are account settings in SNS (Tokyo, `ap-northeast-1`). CDK does not manage them.

1. **Leave the SMS sandbox.** A new account can only text numbers it has verified. In the SNS console, open **Text messaging (SMS)** and request production access. That opens a support case.
2. **Raise the monthly spend limit.** The default is USD 1, which runs out after a few texts. Ask for the limit in the same case, then set it under **Text messaging preferences**. Each text costs about USD 0.08 to a Japanese number. A Japanese text with a link is two or three segments, and each segment is charged.
3. **Set the default message type to Transactional** in the same preferences. The API also sends it on every message.
4. Deploy, then set `SMS_ENABLED=true` in `apps/server/.env.prod` and deploy again.
5. An admin turns SMS on per clinic in the admin app (`/clinics/{facilityId}`). Owners see it read-only, because it is meant to be a paid add-on (`canChangeSms` in `src/booking/sms.ts`).

Test with your own mobile on the showcase clinic before you tell a clinic it is on.

## Logging

A text holds the clinic's name and the patient's private manage link, so no log has the text, the number, or the link, in any environment. `Booking SMS logged` and `Booking SMS failed` carry the booking id and the text's length only. A local run (not production, not tests) writes each text to `apps/server/.email-previews/<time>-<bookingId>-…-sms/body.txt`, which is gitignored, so you can follow the manage link. Booking emails follow the same rule: `Booking email logged` has no subject or body, and the local preview has both.
