-- Services a facility offers that are not medical departments (#430): STI testing, HIV care, PrEP,
-- PEP, doxy-PEP, contraception, emergency contraception, abortion, and gender-affirming care. Search
-- files them under the sexual & reproductive health, LGBTQ+ care, and women's health care areas.
--
-- An empty list is unknown, and readers see nothing. Every existing facility starts unknown: a
-- moderator records a service only from the clinic's own site or a call, so there is no backfill.
-- The CHECK keeps values to the controlled list in packages/utils/src/careServices.ts; adding a
-- service is a new migration. The table already grants the API and the db:prod roles, and the
-- column holds no personal data, so no grant or policy changes.
ALTER TABLE facilities
  ADD COLUMN care_services jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE facilities
  ADD CONSTRAINT facilities_care_services_known
  CHECK (
    jsonb_typeof(care_services) = 'array'
    AND care_services <@ '[
      "STI_TESTING", "HIV_CARE", "PREP", "PEP", "DOXY_PEP",
      "CONTRACEPTION", "EMERGENCY_CONTRACEPTION", "ABORTION", "GENDER_AFFIRMING_CARE"
    ]'::jsonb
  );
