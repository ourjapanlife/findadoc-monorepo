# Professional names

A healthcare professional has exactly two names (#282):

- `en_US`: the romaji name, in Latin letters. First and last name are required. A middle name is allowed.
- `ja_JP`: the Japanese name. A Japanese doctor's name is in kanji or kana. A doctor whose name is not Japanese is written in katakana. First and last name are required. There is no middle name.

There are no other locales. A name in another language can be machine-translated, or it is on the clinic's own site.

## Where the rule is checked

- `validateNames` in `src/validation/validationHealthcareProfessional.ts`. Creating or updating a professional needs both names. A submission draft may hold one of the two, because the submitter types one free-text name and a moderator adds the other. Approving the submission needs both.
- Error codes: `NAME_LOCALE_REQUIRED`, `NAME_LOCALE_NOT_ALLOWED`, `MIDDLE_NAME_NOT_ALLOWED`, `NAME_IS_A_TITLE`.
- A name part is never only a title: 先生, 医師, 院長, Sensei, Doctor, Dr and the others in `TITLES_NOT_NAMES`. A source that writes 高橋先生 leaves the title where the given name belongs. Creating, updating and approving refuse it (`NAME_IS_A_TITLE`). A draft may still hold the submitter's text. When the given name is unknown, the moderator finds it in the MHLW license search or on the clinic's site; nobody guesses one.
- The moderation editor (`ModProfessionalNamesEditor.vue`) shows two fixed rows and offers no other locale.
- The database: `hps_names_two_locales` (`20261117100000_hps_names_two_locales.sql`) refuses a row that does not hold exactly one `en_US` and one `ja_JP` name, each with a first and a last name, and no Japanese middle name. Submissions are a separate table, so a draft with one name is not affected.

Pages show the Japanese name on a Japanese page and the romaji name on every other page (`formatHealthcareProfessionalName` in `apps/web/utils/nameUtils.ts`). There is no fallback to the other name.

## Name review

`hps.name_review` is the moderator queue, like `license_review`:

- `NEEDS_REVIEW`: the backfill generated one of the names, could not fill it, or moved a Japanese middle name into the first name.
- `CONFIRMED`: a moderator saved the names.
- `null`: nothing to check.

Saving names in moderation sets `CONFIRMED`. The dashboard's "Needs name review" filter lists the queue.

## Backfill

The #282 backfill ran on production on 2026-11-16 and has been deleted. Every professional then had exactly one romaji and one Japanese name, and moderators cleared the 11 generated Japanese names from the queue. A new professional gets no generated name: the moderator enters both.
