# Translating the Site

The site's interface text lives in `apps/web/i18n/locales`. English (`en.json`) is the source. Every other file must have every English key, with the same `{placeholders}`, and a translation instead of the English sentence. `pnpm lint:locales` checks this, and web typecheck runs it too.

## Adding Text

Add the English key, then translate it into every locale file in the same pull request. An AI assistant can draft the translations. When it does:

- change only keys that are missing or still the English sentence. Leave reviewed translations alone.
- keep every `{placeholder}` and the same number of `|` plural forms.
- send only interface text from `en.json`. Never directory data, names, or anything a user typed.
- ask a native speaker to read anything a patient relies on, and review the diff like any other change.

The site never calls a model at runtime.

## Health Glossary

`apps/web/i18n/healthGlossary.json` lists health terms that must be translated the same way everywhere, such as 保険証 (health insurance card), 処方箋 (prescription), and #7119. Give it to whoever translates, person or assistant. Add a term there when a translation keeps getting it wrong.

`symptomSearchWords` is not a sentence to translate. Each value is the words people type into the search box for that symptom in that language, separated by semicolons: everyday words, formal words, and first-person phrases such as "I'm sad" or "I want to die". Do not use `|`, `@`, `{`, `}`, or `$` in them. `symptomSearchWords.spec.ts` checks that every crisis and emergency word raises its notice and that no other word does.

## What Is Not Translated

Directory data stays in the languages it was written in: clinic and doctor names, addresses, and the visitor note, which a moderator writes in English and Japanese. Do not machine-translate directory data.
