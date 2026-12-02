-- The public "Add a doctor" form can name the doctor's facility without a Google Maps link.
--
-- A visitor now picks one of our facilities, types the facility's name, or pastes a Maps link.
-- A picked facility already had a home: submissions.facilities_id, which approval uses to link
-- the new professional to that facility instead of creating one. A typed name is new, so it
-- gets its own column. It names a clinic or hospital, not a person, and the API caps it at
-- 200 characters. It is nullable, so existing rows need no backfill. The submissions table is
-- already closed to the db:prod roles, so no grant or policy changes.
ALTER TABLE submissions
  ADD COLUMN facility_name text;

ALTER TABLE submissions
  ADD CONSTRAINT submissions_facility_name_length
  CHECK (facility_name IS NULL OR char_length(facility_name) <= 200);
