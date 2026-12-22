-- Hold the hostnames the app split will use (#252, #259), so no clinic site can
-- take one as its slug. `book`, `app`, `admin`, and `accounts` become separate
-- apps on `*.findadoc.jp`. The list matches RESERVED_HOST_LABELS in
-- apps/web/utils/clinicLanding.ts.

ALTER TABLE clinic_sites
  ADD CONSTRAINT clinic_sites_slug_not_reserved
    CHECK (slug NOT IN (
      'www', 'api', 'mcp', 'docs', 'admin', 'mail', 'app', 'localhost',
      'book', 'booking', 'accounts', 'auth', 'clinics', 'cdn', 'static', 'preview', 'staging'
    ));
