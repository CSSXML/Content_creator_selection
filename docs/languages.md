# Chinese / English interface

The source dictionary is `/mutilang.json` (spelling retained as requested). Build/test preparation copies it to `public/mutilang.json` for static download. UI components render through `src/localization.js`; switching language does not change stored form values, offer text, names or messages. The browser remembers `counter.locale` as `zh-TW` or `en`.

Administrators can open `/admin/translations`, search terms, edit both languages, import JSON and export the draft. Importing only changes the draft; **Save translations** publishes it. The API stores overrides in `site_translations`, not in the deployed static asset. A revision check prevents one administrator from silently overwriting another's changes. Other browsers receive updates on navigation/reload. If the API is unavailable, the bundled dictionary remains usable.

```json
{
  "version": 1,
  "locales": {
    "zh-TW": { "總覽": "總覽" },
    "en": { "總覽": "Overview" }
  }
}
```

Keys are stable source phrases, shared by both languages. Keep `{0}`, `{1}`, etc. in both translations; their order may change. Importing a partial dictionary merges it with defaults. Values are plain text, not HTML. Missing keys fall back to their source text. For dynamic system sentences, use explicit message parameters; leave member-supplied parameters untranslated.

Apply `migrations/005_translations.sql` to an existing upgraded installation, or the cumulative `all2.sql`. The same migration is included in the versioned maintenance bundle. No migration runs automatically during build or deployment.

Validation: `npm run check`, `node tests/translations-ui.mjs` with the local Vite server, and `node tests/translations-db.mjs` against the isolated PostgreSQL fixture on port 55441. The browser tests intercept APIs; the database test does not read production credentials.
