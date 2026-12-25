-- Test clinics and test doctors, for trying the clinics dashboard and listing verification on
-- production without a real clinic.
--
-- facilities.is_test  a clinic made by the create-test-clinic script. It must be hidden, so it
--                     stays out of search, hubs, the sitemap, and every other public list. Unlike
--                     another hidden clinic, it can be claimed and read by id, so its claim link
--                     and the dashboard work.
-- hps.is_test         a doctor made with a test clinic. Public doctor lists leave it out; a read
--                     by id still works, so the doctor's profile page in the clinics app loads.
--
-- Only the script sets these. Nothing in the API or the apps can turn them on or off.

ALTER TABLE facilities
  ADD COLUMN is_test boolean NOT NULL DEFAULT false;

ALTER TABLE facilities
  ADD CONSTRAINT facilities_test_is_hidden
    CHECK (NOT is_test OR hidden_at IS NOT NULL);

ALTER TABLE hps
  ADD COLUMN is_test boolean NOT NULL DEFAULT false;
