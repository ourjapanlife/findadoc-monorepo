-- Let a moderator confirm an online facility (#450).
--
-- facilities_confirmed_requires_city refused CONFIRMED without a city, and an online facility
-- has no address, so it has no city and could never be confirmed. The rule now also accepts an
-- online facility with an https website: that website is where the moderator checks that the
-- clinic is run from Japan and sees patients in Japan. An in-person facility still needs a city.
-- The new rule only accepts more rows, so existing rows pass and it is checked here at once.
ALTER TABLE facilities
  DROP CONSTRAINT facilities_confirmed_requires_city;

ALTER TABLE facilities
  ADD CONSTRAINT facilities_confirmed_requires_city
    CHECK (
      verification_status <> 'CONFIRMED'
      OR city_id IS NOT NULL
      OR (online AND contact ->> 'website' LIKE 'https://%')
    );
