-- Shortens how long submission notes stay after a decision, from 180 to 90 days (#271).
--
-- Notes are visitor and moderator free text and can hold a name, a phone number, or health
-- details. Once a moderator approves or declines, the notes have done their job, so APPI
-- Art. 22 points to deleting them soon after. 90 days matches the booking cancel and
-- decline notes. apps/server/docs/submission-retention.md records the reasoning.
--
-- The API now sets 90 days on every new decision (notesRetention.ts). This moves the rows
-- decided before it. Every decided row has retain_until = decision + 180 days (a decision
-- sets it, an edit that keeps the status does not move it, and the backfill used the same
-- rule), so subtracting 90 days gives decision + 90 days. A row that is now past due is
-- cleared by the next daily purge. Undecided rows keep their 365-day submit cap.
--
-- A migration runs once, so the 90 days are subtracted once.
UPDATE submissions
SET retain_until = retain_until - interval '90 days'
WHERE status IN ('approved', 'rejected')
  AND retain_until IS NOT NULL;
