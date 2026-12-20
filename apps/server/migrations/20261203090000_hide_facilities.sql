-- Moderators hide a facility that is not ready for the public, such as a clinic still testing
-- booking. Hidden is not archived: archived is gone for good and takes no bookings, while a
-- hidden facility keeps taking bookings through its booking link and clinic site.
--
-- hidden_at      when a moderator hid the row. Null means the row is listed.
-- hidden_reason  why, written by the moderator. Required while hidden, at most 500 characters.
-- hidden_by      the Auth0 sub of that moderator, the same id audit_logs.updated_by stores.
--
-- A hidden facility is left out of the public directory reads: search, clinic pages, hubs,
-- the sitemap, the MCP server, and the doctor pages' clinic links. Booking does not read these
-- columns. Later states (temporarily closed, and so on) are a separate change.
--
-- A facility is archived or hidden, never both: the two say different things about booking, and
-- unarchiving must not leave a clinic silently hidden. The API refuses the second state, and
-- facilities_archived_or_hidden is the last check.
-- All columns are nullable, so existing rows stay listed and no backfill is needed. The table
-- already grants the API and the db:prod roles, and the new columns hold no personal data, so
-- no grant or policy changes.
ALTER TABLE facilities
  ADD COLUMN hidden_at timestamptz,
  ADD COLUMN hidden_reason text,
  ADD COLUMN hidden_by text;

ALTER TABLE facilities
  ADD CONSTRAINT facilities_hidden_reason
  CHECK (
    (hidden_at IS NULL AND hidden_reason IS NULL AND hidden_by IS NULL)
    OR (
      hidden_at IS NOT NULL
      AND coalesce(btrim(hidden_reason), '') <> ''
      AND char_length(hidden_reason) <= 500
      AND coalesce(btrim(hidden_by), '') <> ''
    )
  );

ALTER TABLE facilities
  ADD CONSTRAINT facilities_archived_or_hidden
  CHECK (archived_at IS NULL OR hidden_at IS NULL);
