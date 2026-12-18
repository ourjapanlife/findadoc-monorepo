-- Clinics manage their own listing, and doctors their own profile, in the clinics app.
-- apps/server/docs/listing-claims.md is the rule.
--
-- booking_plans: the facilities that may take bookings. A clinic membership opens the booking
-- tabs and roles only at one of these, so an owner who claimed a listing cannot turn booking on
-- by saving booking settings. Admins add a plan. Every facility already set up for booking
-- (booking settings, a member, or a hosted page) gets one here.
--
-- facility_verifications: a facility whose representative was verified, by an approved claim or
-- because an admin set the clinic up. Its owner edits the listing. The booking clinics count as
-- verified, since an admin invited their owners.
--
-- listing_claims: one person's request to manage one facility. The document object is deleted 90
-- days after the decision and the row 2 years after it (purge). The contact code is kept only as
-- a hash, and only until the contact step passes or the claim is decided.
--
-- professional_accounts: a doctor's sign-in for their own profile, invited by a verified clinic's
-- owner. The registration number and year are cleared 30 days after the license is decided.
--
-- listing_change_requests: owner and doctor edits that a moderator approves (names, address, pin,
-- doctor names, license).

CREATE TABLE booking_plans (
  facility_id uuid PRIMARY KEY REFERENCES facilities (id) ON UPDATE CASCADE ON DELETE CASCADE,
  source text NOT NULL,
  created_by text,
  created_date timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT booking_plans_source_check CHECK (source IN ('backfill', 'admin'))
);

INSERT INTO booking_plans (facility_id, source)
SELECT facility_id, 'backfill' FROM booking_settings
UNION
SELECT facility_id, 'backfill' FROM clinic_memberships WHERE facility_id IS NOT NULL
UNION
SELECT facility_id, 'backfill' FROM clinic_sites WHERE facility_id IS NOT NULL
ON CONFLICT (facility_id) DO NOTHING;

CREATE TABLE listing_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id uuid NOT NULL REFERENCES facilities (id) ON UPDATE CASCADE ON DELETE CASCADE,
  auth0_sub text NOT NULL,
  email text NOT NULL,
  status text NOT NULL DEFAULT 'draft',
  claimant_name text,
  claimant_title text,
  attested_at timestamptz,
  email_domain_matched boolean NOT NULL DEFAULT false,
  contact_code_hash text,
  contact_code_attempts integer NOT NULL DEFAULT 0,
  contact_verified_at timestamptz,
  document_kind text,
  document_object_key text,
  document_content_type text,
  submitted_at timestamptz,
  decided_by text,
  decided_at timestamptz,
  decision_note text,
  created_date timestamptz NOT NULL DEFAULT now(),
  updated_date timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT listing_claims_status_check
    CHECK (status IN ('draft', 'pending', 'approved', 'rejected', 'withdrawn')),
  CONSTRAINT listing_claims_document_kind_check
    CHECK (document_kind IS NULL OR document_kind IN ('insurance_designation', 'opening_notice', 'registry_certificate')),
  CONSTRAINT listing_claims_email_check CHECK (email = lower(email)),
  CONSTRAINT listing_claims_name_length CHECK (claimant_name IS NULL OR char_length(claimant_name) BETWEEN 1 AND 100),
  CONSTRAINT listing_claims_title_length CHECK (claimant_title IS NULL OR char_length(claimant_title) BETWEEN 1 AND 100),
  CONSTRAINT listing_claims_note_length CHECK (decision_note IS NULL OR char_length(decision_note) <= 1000),
  CONSTRAINT listing_claims_attempts_check CHECK (contact_code_attempts BETWEEN 0 AND 5),
  CONSTRAINT listing_claims_pending_complete CHECK (
    status IN ('draft', 'withdrawn')
    OR (
      claimant_name IS NOT NULL
      AND claimant_title IS NOT NULL
      AND attested_at IS NOT NULL
      AND document_kind IS NOT NULL
      AND submitted_at IS NOT NULL
    )
  ),
  -- The phone check may finish after the claim is sent, but an approved claim has passed it.
  CONSTRAINT listing_claims_approved_contact CHECK (
    status <> 'approved' OR email_domain_matched OR contact_verified_at IS NOT NULL
  ),
  CONSTRAINT listing_claims_decided CHECK (
    (status IN ('approved', 'rejected')) = (decided_at IS NOT NULL)
  )
);

-- One open claim per person per facility.
CREATE UNIQUE INDEX listing_claims_open_key
  ON listing_claims (facility_id, auth0_sub)
  WHERE status IN ('draft', 'pending');

CREATE INDEX listing_claims_status_idx ON listing_claims (status, submitted_at);
CREATE INDEX listing_claims_auth0_sub_idx ON listing_claims (auth0_sub);

CREATE TABLE facility_verifications (
  facility_id uuid PRIMARY KEY REFERENCES facilities (id) ON UPDATE CASCADE ON DELETE CASCADE,
  source text NOT NULL,
  claim_id uuid REFERENCES listing_claims (id) ON DELETE SET NULL,
  verified_by text,
  verified_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT facility_verifications_source_check CHECK (source IN ('claim', 'admin'))
);

INSERT INTO facility_verifications (facility_id, source)
SELECT facility_id, 'admin' FROM booking_plans
ON CONFLICT (facility_id) DO NOTHING;

CREATE TABLE professional_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hps_id uuid NOT NULL REFERENCES hps (id) ON UPDATE CASCADE ON DELETE CASCADE,
  invited_email text NOT NULL,
  invited_by text NOT NULL,
  invited_by_facility_id uuid NOT NULL REFERENCES facilities (id) ON UPDATE CASCADE ON DELETE CASCADE,
  auth0_sub text,
  claimed_at timestamptz,
  license_number text,
  license_year integer,
  license_status text NOT NULL DEFAULT 'unsubmitted',
  license_submitted_at timestamptz,
  license_decided_by text,
  license_decided_at timestamptz,
  license_decision_note text,
  created_date timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT professional_accounts_email_check
    CHECK (invited_email = lower(invited_email)
      AND invited_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  CONSTRAINT professional_accounts_license_status_check
    CHECK (license_status IN ('unsubmitted', 'pending', 'verified', 'rejected')),
  CONSTRAINT professional_accounts_license_number_check
    CHECK (license_number IS NULL OR license_number ~ '^[0-9]{1,6}$'),
  CONSTRAINT professional_accounts_license_year_check
    CHECK (license_year IS NULL OR license_year BETWEEN 1940 AND 2100),
  CONSTRAINT professional_accounts_note_length
    CHECK (license_decision_note IS NULL OR char_length(license_decision_note) <= 1000),
  CONSTRAINT professional_accounts_claimed CHECK ((auth0_sub IS NULL) = (claimed_at IS NULL)),
  CONSTRAINT professional_accounts_pending_has_number
    CHECK (license_status <> 'pending' OR (license_number IS NOT NULL AND license_year IS NOT NULL))
);

-- One account per professional, and one professional per Auth0 user.
CREATE UNIQUE INDEX professional_accounts_hps_key ON professional_accounts (hps_id);
CREATE UNIQUE INDEX professional_accounts_sub_key ON professional_accounts (auth0_sub) WHERE auth0_sub IS NOT NULL;
CREATE INDEX professional_accounts_pending_email_idx
  ON professional_accounts (invited_email) WHERE auth0_sub IS NULL;
CREATE INDEX professional_accounts_license_status_idx ON professional_accounts (license_status);

CREATE TABLE listing_change_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id uuid REFERENCES facilities (id) ON UPDATE CASCADE ON DELETE CASCADE,
  hps_id uuid REFERENCES hps (id) ON UPDATE CASCADE ON DELETE CASCADE,
  changes jsonb NOT NULL,
  requested_by text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  decided_by text,
  decided_at timestamptz,
  decision_note text,
  created_date timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT listing_change_requests_target CHECK ((facility_id IS NULL) <> (hps_id IS NULL)),
  CONSTRAINT listing_change_requests_status_check CHECK (status IN ('pending', 'approved', 'rejected', 'withdrawn')),
  CONSTRAINT listing_change_requests_changes_object CHECK (jsonb_typeof(changes) = 'object'),
  CONSTRAINT listing_change_requests_note_length CHECK (decision_note IS NULL OR char_length(decision_note) <= 1000),
  CONSTRAINT listing_change_requests_decided CHECK ((status IN ('approved', 'rejected')) = (decided_at IS NOT NULL))
);

CREATE INDEX listing_change_requests_status_idx ON listing_change_requests (status, created_date);
CREATE UNIQUE INDEX listing_change_requests_open_facility_key
  ON listing_change_requests (facility_id) WHERE status = 'pending' AND facility_id IS NOT NULL;
CREATE UNIQUE INDEX listing_change_requests_open_hps_key
  ON listing_change_requests (hps_id) WHERE status = 'pending' AND hps_id IS NOT NULL;

ALTER TABLE booking_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE listing_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE facility_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE professional_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE listing_change_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE booking_plans, listing_claims, facility_verifications, professional_accounts,
  listing_change_requests FROM PUBLIC, anon, authenticated;

-- The API only. The operator roles get none of these: they hold names, documents, and licenses.
DO $$
DECLARE
  table_name text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rds_iam') THEN
    RETURN;
  END IF;

  FOREACH table_name IN ARRAY ARRAY[
    'booking_plans', 'listing_claims', 'facility_verifications', 'professional_accounts', 'listing_change_requests'
  ] LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO findadoc_api', table_name);
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = table_name AND policyname = 'findadoc_api_all'
    ) THEN
      EXECUTE format(
        'CREATE POLICY findadoc_api_all ON public.%I FOR ALL TO findadoc_api USING (true) WITH CHECK (true)',
        table_name
      );
    END IF;
  END LOOP;
END $$;
