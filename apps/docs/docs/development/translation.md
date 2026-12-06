# Translating the Site

The site's interface text lives in `apps/web/i18n/locales`. English (`en.json`) is the source. Every other file must have every English key, with the same `{placeholders}`, and a translation instead of the English sentence. `pnpm lint:locales` checks this, and web typecheck runs it too.

## Filling Missing Keys With AI

When you add English text, `pnpm --filter @findadoc/web i18n:translate` can draft the other languages. It sends the missing English strings to Claude and prints the translations it would add. It runs one locale at a time:

```bash
pnpm --filter @findadoc/web i18n:translate --locale ja
pnpm --filter @findadoc/web i18n:translate --locale ja --write
```

The first command is a dry run. The second writes the locale file. Review the diff before you commit it, and ask a native speaker to read anything a patient relies on.

The script:

- translates only keys that are missing or still the English sentence. A key that already has a translation is never sent or changed.
- drops a translation whose `{placeholders}` or `|` plural forms do not match English, and lists those keys so you can fix them by hand.
- sends only interface text from `en.json`. Never directory data, names, or anything a user typed.
- runs only on your computer. The site never calls a model.

It needs an Anthropic API credential: run `ant auth login`, or set `ANTHROPIC_API_KEY`.

## Health Glossary

`apps/web/i18n/healthGlossary.json` lists health terms that must be translated the same way everywhere, such as 保険証 (health insurance card), 処方箋 (prescription), and #7119. The script adds the terms a batch uses to its instructions. Add a term there when a translation keeps getting it wrong.

## What Is Not Translated

Directory data stays in the languages it was written in: clinic and doctor names, addresses, and the visitor note, which a moderator writes in English and Japanese. Do not run this script on directory data.
