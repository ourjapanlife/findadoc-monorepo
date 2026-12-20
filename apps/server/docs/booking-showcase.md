# Booking: full flow, showcase, and test runbook

How booking works end to end, how to demo it on the multilingual online clinic
(`multilingual-online-clinic`), and what to check when testing. The rules
behind it are in [booking-access.md](./booking-access.md).

Showcase ids:

| | |
|---|---|
| Clinic subdomain | `multilingual-online-clinic` |
| Facility id (the Book and dashboard id) | `c32c316a-a368-499b-abaf-c5c973cb67e5` |
| Clinic site id | `a303a8ac-31c9-45d8-96d1-cf6630aa11bd` |
| Forms it offers | `showcase-intake-v1` version 4 (online consult: contact with a Japanese phone and address, visit with language and symptoms, insurance card, photo, payment method). The local seed also offers `findadoc-intake-v1`. |

---

## 1. The whole flow

```
PATIENT (signed out)                     CLINIC (signed in)                 EMAIL
────────────────────                     ──────────────────                 ─────
Clinic page → Book
  book.findadoc.jp/{facilityId}
Pick length + open time
Fill the form, upload files
Submit ───────────────▶ appointment = REQUESTED (slot held)         ──▶ patient: "We received your request" + manage link
Success screen shows                                                ──▶ clinic: "New appointment request"
  the private manage link
                                         Dashboard → Requests
                                         Open the request
                                         Confirm ──▶ CONFIRMED              ──▶ patient: "Your appointment is confirmed"
                                           or Decline (+note) ──▶ DECLINED  ──▶ patient: "…declined" + note   (slot freed)
                                           or Cancel (+note) ──▶ CANCELLED  ──▶ patient: "…cancelled" + note  (slot freed)
Open the manage link
  book.findadoc.jp/manage#{token}
Cancel (+reason) ─────▶ CANCELLED by the patient (slot freed)       ──▶ clinic: "Cancelled by the patient"
                                         After the visit:
                                         Mark completed ──▶ COMPLETED
```

- **`requested` and `confirmed` hold the time.** As soon as a request is declined or cancelled, the time is offered on the Book page again.
- A patient can cancel until the visit starts. A closed appointment (declined, cancelled, completed) can't be reopened.
- **The manage link works without email.** It is on the success screen, and the same link is in the confirmation email. Anyone with the link can view and cancel that one booking, so treat it like a password.
- Who can open the dashboard: clinic owners and staff see their own clinic once they're invited and sign in. An admin who is not a member sees no tab there, and never a booking (#192); admins invite members and turn interpretation and SMS on in the admin app's **Clinic accounts**. Moderators do not see bookings.

## 2. Email

SES has production access (#157), so mail goes to any address.

| Where you run it | What happens to booking emails |
|---|---|
| Local (`SES_FROM_ADDRESS` not set) | Nothing is sent. The API terminal logs `Booking email logged` with the full `textBody`, including the manage link. |
| Production | Delivered to the patient, and to the clinic's members. |

Clinic notices go to the clinic's members only (#161). A clinic with no members gets no notice; the request still shows in its dashboard and in moderation. Directory contacts (clinic-page doctors, the facility contact email, linked professionals) are never emailed.

**For a production demo, use internal addresses only**: invite your own address as a member of the showcase clinic (admin app → Clinic accounts), and type an internal address as the demo patient. Member emails get clinic notices even before the invite is claimed.

## 3. Where to run the demo

| | Local laptop | Production (`findadoc.jp`) |
|---|---|---|
| Works today | Yes, on this branch | Only after #153 is merged and deployed |
| Open times | Weekly hours: weekdays 09:00–12:00, 13:00–17:00 JST (seed) | None until a clinic sets them. `20261031090000_clear_booking_requests.sql` removed the showcase hours |
| Emails | Printed in the API terminal | Real; use internal addresses only |
| Sign-in | Real Auth0, an account that **owns the showcase clinic** (section 4) | Same: an admin invites their own email as owner |
| Risk | Laptop has to run the stack | Real data; demo bookings stay in the database unless cancelled |

**Recommendation for tomorrow: run it locally.** It doesn't depend on a deploy or on SES, and you can show the emails in the API terminal. Use production only if #153 is deployed tonight and you have time to rehearse there.

## 4. Night-before setup: local

From the repo root, on this branch.

1. **Free port 54322.** `pnpm dev:seeded` **resets whatever database answers on 54322** before it starts Docker, so check the port itself first. This lists any process listening there, in Docker or not:
   ```bash
   lsof -nP -iTCP:54322 -sTCP:LISTEN
   ```
   It should print nothing, or only `findadoc-db`. Stop anything else: `docker stop <container>` for a container (its data is kept), or stop a Postgres installed on this machine through its service manager (`brew services stop postgresql@17`, `sudo systemctl stop postgresql`). To leave it running, use another port instead, with the same `PGPORT` for every command: `PGPORT=54323 pnpm db:start`, then `PGPORT=54323 pnpm dev:seeded`.
2. **Start everything with fresh demo data.**
   ```bash
   nvm use
   corepack enable
   corepack prepare pnpm@10.27.0 --activate
   pnpm dev:seeded
   ```
   This starts the `findadoc-db` container, applies every migration, seeds the directory and the showcase clinic, opens its weekday hours for the next 14 days, and runs the site on `http://localhost:3000` and the API on `http://127.0.0.1:4000`. **Seed the night before or the morning of**, because the hours start from the day you seed.
3. **Two browser windows:**
   - **Patient window**: a private or incognito window, signed out.
   - **Clinic window**: a normal window. Sign in at `http://localhost:3000`. Local runs use real Auth0; there is no auth bypass. Admins no longer see bookings (#192), so make your account an owner of the showcase clinic, either way:
     - As an admin: the admin app (`pnpm --filter @findadoc/admin dev`, against the API already running) → **Clinic accounts** → the showcase → invite your own verified email as **Owner**, then reload the clinic dashboard on the site. Your sign-in claims it.
     - Any account: copy your Auth0 sub (Auth0 dashboard → User Management → Users), then run `pnpm --filter @findadoc/server e2e:clinic-owner '<your Auth0 sub>' c32c316a-a368-499b-abaf-c5c973cb67e5`. It only runs against the local database.
     `pnpm dev:seeded` resets the database, so do this again after each reseed.
4. **Unlock the clinic page.** It's in preview, and the preview cookie is per host. In **both** windows open
   `http://multilingual-online-clinic.localhost:3000/?preview=1` once.
5. **Rehearse sections 6 and 7 once.** Then reset (section 9) so the demo starts clean.

## 5. Night-before setup: production (only if #153 is deployed)

1. `pnpm db:push` has applied `20261029150000_booking_access_lifecycle.sql`.
2. As an admin, open `https://admin.findadoc.jp/clinics/c32c316a-a368-499b-abaf-c5c973cb67e5` and invite your own email as **Owner**. Open the showcase in the clinics app (`https://clinics.findadoc.jp/c32c316a-a368-499b-abaf-c5c973cb67e5`): your sign-in claims it, and notices for the showcase go to you. The clinic's other owners can see that membership. Remove it in the admin app after the demo.
3. As that owner, open **Settings**. Save visit lengths and the intake form (the defaults are filled in), then set **Weekly hours**. Production has no settings and no open times until you do. Close any day you don't want offered on the **Calendar**.
4. Use an internal address for the demo patient (section 2).
5. Open `https://multilingual-online-clinic.findadoc.jp/?preview=1` in both windows.
6. Rehearse, then cancel the rehearsal bookings so their times free up.

## Demo requests

There are none. Migration `20261029170000_showcase_demo_bookings.sql` added one request in each status and open hours for 21–25 December for the production demo. `20261031090000_clear_booking_requests.sql` then reset booking to an empty slate: every request, appointment, painted hour, closure, weekly hour, and booking setting. Upload files not yet purged were marked due, so the daily purge deleted them; their rows stay as the record of the purge. Clinic members and clinic sites stay. To see requests on the dashboard, save settings and hours, then book through the clinic site (section 6).

## 6. Demo script (about 10 minutes)

Replace `localhost:3000` with `www.findadoc.jp` (and `.localhost:3000` with `.findadoc.jp`) on production.

**Act 1: a patient books (patient window)**

1. Open `http://multilingual-online-clinic.localhost:3000/?preview=1` (the preview cookie gates the landing and Book). *"This is a clinic's own page on its subdomain."* Switch the language to show it's multilingual.
2. Click **Book**. You land on Find a Doc Book (run `pnpm dev:book` too): `localhost:3003/c32c316a-…?preview=1`, which sets the cookie there too. *"Booking always happens on Find a Doc Book, so the patient sees one trusted flow for every clinic."*
3. Choose **30 minutes** and a time tomorrow. Fill **Contact** (use an email you can show), **Visit**, and **Documents** (any small JPG/PNG/PDF for the insurance card and photo). Submit.
4. The success screen shows the reference and **View or cancel this request**. *"No account needed. This private link is also emailed."* Keep this tab open.
5. Go back to the Book page: that time is gone. *"The slot is held while the clinic decides."*

**Act 2: the clinic responds (clinic window)**

6. Open `http://multilingual-online-clinic.localhost:3000/dashboard`. It redirects to the clinics app, `localhost:3002/c32c316a-…`. *"The clinic's own subdomain takes staff to their dashboard."*
7. **Requests** (filtered to *Requested*): open the new request. Show the answers, and download the insurance file. *"Identity documents are kept for 30 days, then purged."*
8. Click **Confirm**. Status becomes *Confirmed*.
9. **Calendar**: the appointment is green on top of the clinic's open hours. Drag to add an hour; click an open block to remove it, and **Undo** in the toast puts it back. Click the appointment to jump back to the request.
10. Locally, show the API terminal: the two `Booking email logged` entries (patient receipt, clinic notice) and the *confirmed* email.

**Act 3: the patient cancels (patient window)**

11. Open the manage link (refresh the tab). It now says **Confirmed**. Click **Cancel this appointment**, give a reason, confirm.
12. Clinic window → refresh the request: *Cancelled · by the patient* with the reason. The Book page offers that time again.

**Act 4: forms and settings, "built for many clinics" (clinic window)**

13. **Settings**: tick **15 minutes** off and save, then show the Book page no longer offers 15 minutes.
14. **Intake forms**: the clinic offers several form types and picks a default. Locally the showcase offers both. Open `localhost:3003/c32c316a-…?form=findadoc-intake-v1` to show the shorter standard form. *"Find a Doc provides the forms; each clinic chooses which ones it uses. Clinic-written forms come next (#166)."*
15. **Team**: invite a staff email. *"Staff see this clinic only, never another clinic's patients."*

**Optional: decline**

16. Book again as the patient, then **Decline** with a note ("Fully booked that morning"). The time is freed, and the patient email in the terminal includes the note.

## 7. Test checklist

Run these before the demo. Expected results assume the local seed.

Playwright runs 1, 5, 6, 7, 8, 10, and 12 on every pull request against the seeded showcase: `apps/book/tests/e2e/bookingFlow.spec.ts` as a signed-out patient, and `apps/clinics/tests/e2e/clinicDashboard.spec.ts` as the Auth0 test user, which it makes an owner of the showcase first (`pnpm --filter @findadoc/server e2e:clinic-owner`). The run's report has a screenshot of each dashboard tab.

| # | Test | Steps | Expected |
|---|---|---|---|
| 1 | Subdomain Book | Clinic page → Book (header and the Book section) | Lands on `localhost:3003/c32c316a-…` with the clinic's name and colour |
| 1a | Book is hidden | In a private window, open `localhost:3003/c32c316a-…` without `?preview=1`, and the directory clinic page | 404, and no Book button on the clinic page |
| 2 | Open times | Pick 15, 30, 45, 60 min | Only weekday times 09:00–12:00 and 13:00–17:00 JST that fit the whole visit; 60 min never crosses the lunch break |
| 3 | Required fields | Press Next with an empty required field | Stays on the step with an error |
| 4 | Upload types | Upload a `.txt` or a file over 8 MB | Rejected with a message |
| 5 | Submit | Complete and submit | Success screen with the manage link; API logs 2 emails |
| 6 | Slot held | Book page again, same length | That start (and overlapping starts) are gone |
| 7 | Double booking | Two patient windows pick the same time; submit both | Second gets a submit error and is not booked; only one request appears in the dashboard |
| 8 | Confirm | Dashboard → request → Confirm | *Confirmed*; patient email logged; calendar shows green |
| 9 | Stale click | Two clinic windows on the same request; Confirm in both | Second shows "could not update… latest status shown" |
| 10 | Decline | New booking → Decline with a note | *Declined*; slot back on the Book page; note in the patient email |
| 11 | Clinic cancel | Confirmed booking → Cancel appointment | *Cancelled · by the clinic*; slot freed |
| 12 | Patient cancel | Manage link → Cancel with a reason | *Cancelled · by the patient* in the dashboard, reason shown; clinic email logged; slot freed |
| 13 | Closed is closed | Manage link of a cancelled booking | Shows *Cancelled*, no cancel button |
| 14 | Bad link | `localhost:3003/manage#nonsense` | "We could not find this booking" |
| 15 | Complete | Confirmed booking → Mark completed | *Completed*, no more buttons |
| 16 | Calendar edit | Drag to add extra time, click it to remove; click a weekly block to close it; Close time mode → all-day row closes a day | Blocks appear, disappear, or show as closed; Book page follows |
| 16a | Weekly hours | Settings → Weekly hours: close Wednesday, save | No Wednesday times on the Book page |
| 17 | Long visit | Paint two touching 30-min blocks on an empty day | A 60-min visit can start at the first block |
| 18 | Settings | Untick 15 min, change default form, save | Book page follows both |
| 19 | `?form=` | `?form=findadoc-intake-v1`, then `?form=nope` | Standard form; unknown id falls back to the default |
| 20 | Signed out dashboard | Patient window → the clinics app's `/c32c316a-…` | Auth0 sign-in, no data |
| 21 | Admin has no bookings | As an admin who is not a member, open the showcase dashboard, then add `?tab=requests` and `&booking=<any id>` | No tab and no booking: the page says this account has no access. A moderator sees no Clinic accounts link in the admin app |
| 22 | Languages | Book in Japanese and one other language | All new screens translated; the manage link keeps the language |
| 23 | Clinic picker | Sign in to the clinics app as a member of more than one clinic | Each clinic shows its number of requested appointments; confirming one lowers it. The site has no account menu |
| 24 | Admin clinic accounts | `/clinics` in the admin app as an admin, choose a clinic | The clinic's account opens there with its members, interpretation, and SMS; inviting yourself as owner shows the bookings in the clinics app |

Clinic-member tests need a membership. Invite claiming needs the Auth0 email claims (see booking-access.md). To attach your Auth0 user id directly instead (local database only):

```bash
pnpm --filter @findadoc/server e2e:clinic-owner '<your Auth0 sub>' c32c316a-a368-499b-abaf-c5c973cb67e5
```

Sign in with that account (admin or not). You see only the showcase clinic. Any other clinic's page in the clinics app says you don't have access. The API adds that role from the row on each request, so deleting the row removes it on the next request.

## 8. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `pnpm db:start`: "Port 54322 is taken by the Docker container …" | Another database on 54322 | Section 4 step 1, or run on another port with `PGPORT` |
| Book page: no times | No open hours in range | Check Settings → Weekly hours and closures on the calendar, or re-seed locally |
| Clinic subdomain doesn't show the clinic page | Preview cookie missing on that host | Open `…/?preview=1` once in that window |
| Dashboard: "This account is not linked to a clinic yet", or an admin sees no tab | No claimed membership for this clinic | Invite yourself as owner in the admin app's Clinic accounts, or run `e2e:clinic-owner` locally (section 4) |
| Dashboard keeps showing "Sign in" | Auth0 session is per origin | Sign in on `localhost:3000` / `www.findadoc.jp`, not the clinic subdomain |
| Request shows **Notify failed** | SES rejected the patient address | Check the address; the patient can use the manage link |
| Clinic gets no email in production | The clinic has no members | Invite one (admin app, Clinic accounts); section 2 |
| Times look shifted | Calendar uses your computer's time zone (#163) | Set your computer to Japan time for the demo |
| Can't find the manage link later | It's only shown once and emailed | Locally: API terminal, `Booking email logged` → `textBody` |

## 9. Reset between runs

- **Local**: stop the dev servers and run `pnpm dev:seeded` again. This wipes and re-seeds the local database, including fresh open hours.
- **Production**: cancel demo bookings from the dashboard (that frees their times). Rows are kept for the record. Remove extra hours you don't want by clicking them, and close weekly blocks the same way.

## Known gaps

Auth0 email claims (#158), scheduled identity-file purge (#159), rate limits (#160), weekly opening hours (#162), calendar time zone (#163), localised emails (#164), dashboard in navigation (#165), clinic-authored forms (#166), browser tests (#167), hard-coded local DB port (#168), facility delete message (#169).
