-- A claimant whose sign-in email is not on the clinic website's domain can ask the API to email
-- the contact code to the email already on the listing, instead of waiting for a moderator's
-- phone call. These columns pace that email: when the last one went, and how many went in all.
-- The code itself stays a hash in contact_code_hash, shared with the phone check.

ALTER TABLE listing_claims
  ADD COLUMN contact_code_emailed_at timestamptz,
  ADD COLUMN contact_code_emails integer NOT NULL DEFAULT 0;

ALTER TABLE listing_claims
  ADD CONSTRAINT listing_claims_contact_code_emails_check CHECK (contact_code_emails >= 0);
