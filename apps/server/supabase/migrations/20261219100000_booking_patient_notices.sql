-- Keep a patient's booking notice until it is sent, so a failed send is retried (#484).
--
-- booking_patient_notices: one row per email or text owed to a patient about a status change.
-- A decline or a cancel erases the patient's answers in the same transaction, so the notice
-- is written there too: destination is the email address or E.164 number, and message the
-- rendered email or text. appointment_status and appointment_changed_at are the status the
-- notice reports and when the appointment took it: a row whose appointment has changed status
-- since, even back to the same one, is deleted instead of sent. The API sends it after
-- the commit and deletes the row; a scheduled
-- run retries a failed one with backoff and gives up after a few tries. A send holds the row
-- lock, and every status change replaces the booking's unsent rows. The daily purge deletes
-- any row three days old (booking/patientNotices.ts), sent or not.

CREATE TABLE booking_patient_notices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_submission_id uuid NOT NULL
    REFERENCES booking_submissions (id) ON UPDATE CASCADE ON DELETE CASCADE,
  appointment_status text NOT NULL,
  appointment_changed_at timestamptz,
  channel text NOT NULL,
  destination text NOT NULL,
  message jsonb NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  created_date timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT booking_patient_notices_channel_check CHECK (channel IN ('email', 'sms')),
  CONSTRAINT booking_patient_notices_destination_check CHECK (char_length(destination) BETWEEN 3 AND 320),
  CONSTRAINT booking_patient_notices_sms_e164 CHECK (channel <> 'sms' OR destination ~ '^\+[1-9][0-9]{6,14}$'),
  CONSTRAINT booking_patient_notices_attempts_check CHECK (attempts >= 0)
);

CREATE INDEX booking_patient_notices_due_idx
  ON booking_patient_notices (next_attempt_at);
CREATE INDEX booking_patient_notices_booking_idx
  ON booking_patient_notices (booking_submission_id, channel);
CREATE INDEX booking_patient_notices_created_idx
  ON booking_patient_notices (created_date);

ALTER TABLE booking_patient_notices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE booking_patient_notices FROM PUBLIC, anon, authenticated;

-- The API only. Operator and read-only roles get nothing: this is patient personal data.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rds_iam') THEN
    RETURN;
  END IF;

  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.booking_patient_notices TO findadoc_api;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'booking_patient_notices'
      AND policyname = 'findadoc_api_all'
  ) THEN
    CREATE POLICY findadoc_api_all ON public.booking_patient_notices
      FOR ALL TO findadoc_api USING (true) WITH CHECK (true);
  END IF;
END $$;
