-- Confirm a patient's SMS number with a one-time code before a booking request is stored (#483).
--
-- booking_sms_verifications: one row per code texted from the Book page. phone is the
-- E.164 number the code went to; submitBooking accepts SMS only for that number, at that
-- clinic, with the right code, once. code_hash is sha256 of the row id and the code, so the
-- six digits are never stored. attempts counts tries against the code; the API refuses a
-- sixth. A row holds a phone number, so the daily purge deletes it a day after it was made
-- (booking/smsVerification.ts), used or not. The rows also count toward the account-wide
-- SMS budget (booking/sms.ts).
--
-- booking_submissions.sms_verified_at: when the request used a code for its SMS number.
-- Status texts go only to a request that has it, so an opt-in stored without a code never
-- gets one.

CREATE TABLE booking_sms_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id uuid NOT NULL REFERENCES facilities (id) ON UPDATE CASCADE ON DELETE CASCADE,
  phone text NOT NULL,
  code_hash text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_date timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT booking_sms_verifications_phone_e164 CHECK (phone ~ '^\+[1-9][0-9]{6,14}$'),
  CONSTRAINT booking_sms_verifications_attempts_check CHECK (attempts >= 0),
  CONSTRAINT booking_sms_verifications_expiry_check CHECK (expires_at > created_date)
);

CREATE INDEX booking_sms_verifications_phone_created_idx
  ON booking_sms_verifications (phone, created_date);
CREATE INDEX booking_sms_verifications_created_idx
  ON booking_sms_verifications (created_date);

ALTER TABLE booking_sms_verifications ENABLE ROW LEVEL SECURITY;

ALTER TABLE booking_submissions ADD COLUMN sms_verified_at timestamptz;
REVOKE ALL ON TABLE booking_sms_verifications FROM PUBLIC, anon, authenticated;

-- The API only. Operator and read-only roles get nothing: this is patient personal data.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rds_iam') THEN
    RETURN;
  END IF;

  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.booking_sms_verifications TO findadoc_api;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'booking_sms_verifications'
      AND policyname = 'findadoc_api_all'
  ) THEN
    CREATE POLICY findadoc_api_all ON public.booking_sms_verifications
      FOR ALL TO findadoc_api USING (true) WITH CHECK (true);
  END IF;
END $$;
