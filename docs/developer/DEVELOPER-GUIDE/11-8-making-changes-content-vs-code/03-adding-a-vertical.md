# Adding a vertical

A vertical is a kind of site (`content.json`'s `vertical`). The engine has one, `doctor`; **clinic** and
**pharmacy** are the planned next ones. None of their code exists yet. To add one:

1. **Schema branch.** Add its name to `SUPPORTED_VERTICALS` in `src/lib/schema.ts` and one more branch to the
   `ContentSchema` union beside it (`vertical: z.literal("<name>")`, `...coreShape` and its own facts, as
   `doctor` has `practice`), plus a `narrowTo…` helper and its readers in `src/lib/readers.ts`. Every list
   that reads the vertical follows the constant (the site seeds, new-site requests, the intake payload, the
   `unsupported_site` check); the maps keyed by `Content["vertical"]` stop compiling until they name it —
   `PRESENCE_KEYS_BY_VERTICAL` (`presence-platforms.ts`), `SCHEMA_TYPE_BY_VERTICAL` (`structured-data.ts`)
   and `VERTICAL_LABELS` (`restoria/lib/dashboard-copy.ts`, the row's Greek name).
2. **Sections and labels.** Give each section type that suits it the vertical in `verticals`
   (`src/lib/section-types.ts`; `"all"` already covers the shared ones), add its own sections to the registry
   and their field specs, and a Greek label for every new schema field in `src/lib/editor-labels.el.ts`
   (`npm run lint:editor-labels`) with its English in `src/lib/ui-text/en/`.
3. **Example content.** A fictional `content/examples/<name>.content.json` and its stock photos in
   `templates/_shared-media/<name>/`, so «Νέος ιστότοπος…» can start one from the example, a starter or blank;
   then offer it in the new-site dialogs (`NEW_SITE_VERTICAL` in `dashboard-copy.ts` is the one vertical today).
4. **Tests.** The example parses with no dropped key (as `doctor-example.test.ts` does), the seeds build it,
   its sections render, and `isSupportedVertical` / the `unsupported_site` tests (`schema.test.ts`,
   `lib/sites.test.ts`) use a name that is still unsupported. Then update `docs/developer/CONTENT-SCHEMA/` and
   regenerate `docs/developer/SECTION-PROPS.md`.
