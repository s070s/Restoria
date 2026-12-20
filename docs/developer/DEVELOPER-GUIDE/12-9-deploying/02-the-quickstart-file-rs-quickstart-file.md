# The quickstart file (RS-QUICKSTART-FILE)

«Αρχείο γρήγορης έναρξης»: one file for a whole client site in 14 formats (`docx odt xlsx ods xls pdf csv tsv txt md
json yaml toml xml`). The owner's use is in `EDITOR-GUIDE.md` §2.17 (Restoria repo only); the key ↔ content path table is in
[`CONTENT-SCHEMA.md`](../../CONTENT-SCHEMA/README.md) «The quickstart file». Restoria-only: `src/app/(control-plane)` is in `RESTORIA_ONLY_PATHS`, so none of it
(nor the libraries below) reaches a client repository or a public bundle (`site-repo-paths.test.ts`, `admin-imports.test.ts`,
`scripts/bundle-budget.mjs` unchanged).

**Architecture.** Everything is read and written on the server; the browser only picks files, sends them as base64 inside
JSON and saves a download (`R/components/quickstart-api.ts`, `R` = `src/app/(control-plane)/restoria`).

```
browser (R/components/quickstart-*.tsx)             server (R/lib/quickstart-*.ts, routes R/api/**/route.ts)
  panel / dialogs ── JSON {upload: base64} ───────▶  route: guard → readJson(cap) → validate
                  ◀── binary download | JSON ──────      readQuickstartUpload: detectFormat → codec.read → RawRead
                                                           → assembleDocument + validate → photos merged
                                                         import: bind → preset + prepare() → createSiteFromBody
                                                         update: siteToDocument → diff → merge → saveSiteContent
                                                         export: siteToDocument → writeQuickstart → codec.write
                                                         convert / template: writeQuickstart
```

- **Contract:** `R/lib/quickstart-types.ts` (types and constants only, so the screens may import it): formats, `QUICKSTART_LIMITS`,
  the catalog and document types, `QuickstartProblem` codes, `RawRead`, `QuickstartLayout`, `QuickstartCodec`, the route types and
  `QUICKSTART_ROUTES`. Only the main session changes it.
- **Catalog** (`quickstart-catalogue.ts`, the one source of truth for keys, labels in both languages, help, examples, types and targets),
  model (`quickstart-model.ts`: normalizing and validating), layout (`quickstart-layout.ts`), text codecs, `quickstart-read.ts` /
  `quickstart-convert.ts` (`readQuickstartUpload`, `writeQuickstart`), fixtures (an invented doctor). Office codecs, zip, XML and image guards:
  `quickstart-office.ts`, `quickstart-zip.ts`, `quickstart-xml-safe.ts`, `quickstart-images.ts`. Site side: `quickstart-bind.ts` (document → client
  preset + `prepare()` hook of `createSiteWithReport`), `quickstart-smart.ts` (which sections a value adds or removes), `quickstart-design.ts`,
  `quickstart-update.ts` (diff and merge), `quickstart-server.ts` (`siteToBundle`), `quickstart-download.ts`, and the four routes under `R/api/quickstart/`
  and `R/api/sites/[slug]/quickstart/`.
- **Screens:** `components/quickstart-panel.tsx` (outside the «Νέος πελάτης…» form), `quickstart-dialogs.tsx` (import, convert, template),
  `quickstart-site-dialogs.tsx` (export, update review), `quickstart-api.ts` (browser wrapper), `lib/quickstart-copy.ts` (texts, the five Ctrl K
  commands, the picking rules, and `arrangeUpload` with `allowBatch`: a folder with two or more top-level quickstart files and no file picked by hand is a batch, one
  `BatchEntry` per file, a photo going only with the quickstart file named like it, and the top-level `.zip` named like the file as that entry's `zip`; `minBatchFiles: 1` makes a folder of one file a batch too). A batch is checked and created one file after the other by
  `components/quickstart-batch.tsx` (`useBatchImport`: «Άκυρο» or Esc stops after the site in flight; a failure never stops the rest; the check list's unticked rows, `tickedRows`, are left out); «Εισαγωγή φακέλου…» of the new-site menu is `QuickstartImportDialog` with `initialFolder`, checked at once; the rules are the pure
  `lib/quickstart-batch.ts` (`assignBatchFolders`: the k-th file asking for a folder name gets `-k` by its position, never the next free one, so a rerun
  gives every file the name it had and makes only the sites that are missing). «use client» files import only the contract, `quickstart-copy.ts` and existing client modules, never a server `quickstart-*` file
  (`control-plane-gate.test.ts`). English: `src/lib/ui-text/en/quickstart-{formats,office,site,screens}.ts`; the name is in `EDITOR_GLOSSARY`.
- **Word codec** (`quickstart-docx.ts`): the friendly page (A4 portrait; label, help, example and a one-cell gray box per field; an English box only
  where the layout has an English value). Every box holds a content control (`w:sdt`) tagged `key@locale`; the meta values (`_kind`, `_templateVersion`,
  `_locales`, `_labels`, `_design`) are custom document properties `RestoriaKind`, … in `docProps/custom.xml`. Content controls and custom properties
  are the two things Word and LibreOffice keep when they save (hidden text and bookmarks may not); Google Docs drops both, so a one-cell table
  without a tag is read by the label paragraph above it (`label_match`). A multi-cell table is read as the earlier layout (key, label, Greek, English,
  …; fixture `lib/fixtures/quickstart-old-layout-el.docx`). `_templateVersion` stays 1: the file layout changed, the data contract did not.
  A box showing a placeholder («Πατήστε εδώ και γράψτε») reads as empty even when a program drops the placeholder flag.
- **Libraries** (devDependencies; editor only, like `sharp`): `fast-xml-parser`, `yaml`, `smol-toml`, `pdf-lib`, `@pdf-lib/fontkit`, `dejavu-fonts-ttf`
  and SheetJS CE 0.20.3 from its CDN tarball (xls only; never the npm 0.18.x). Each is imported by one module only.
- **Client preset:** the optional block `quickstart` = `{seed?, design?, formsEmail?}` is kept with the client file, applied by
  `createSiteWithReport` (the seed when the request names none; explicit design choices after the random variation) and kept by the sheet's file row «Επιλογή αρχείου…».
- **Safety:** one list of guards with a test each (zip bombs and slip, XXE, macros, external links, CSV formula injection, YAML aliases, encrypted PDFs, image
  checks, size and time caps, secrets): see the plan's §4.3 and the tests beside the modules. A value that looks like a secret is refused `secret_like`.

**Add a field.** (1) Add it to `quickstart-catalogue.ts` (key, group, both labels, help, example, type, targets, fill rule); the coverage test
fails until every schema leaf, form field and preset field is either targeted or in its exclusion list with a reason. (2) Bind it in `quickstart-bind.ts` (document → preset
or `prepare()`) and add what it feeds to `quickstart-smart.ts` if it adds or removes a section. (3) Export it in `quickstart-server.ts` (`siteToDocument`, the inverse of bind) and
decide its update rule in `quickstart-update.ts`. (4) Add the test: the real producer and consumer, an import → export → update round trip with an empty diff. (5) Add the row to the table in
`CONTENT-SCHEMA.md`. Glossary names are enforced by a catalog test; a new Greek text needs its English entry.

**Tests and e2e.** `TZ=UTC npx tsx --test "src/app/(control-plane)/restoria/lib/quickstart-*.test.ts"`; the screens' tests render with `renderToStaticMarkup` (`quickstart-screens.test.ts`) and test the pure helpers
(`quickstart-copy.test.ts`). `node scripts/e2e-editor.mjs` has the quickstart steps (`quickstartSteps`): it writes its files with the real writers
through a small tsx helper into `E2E_TEMP_DIR` (default beside the run's screenshots), imports, exports, updates, converts, checks a refusal and Ctrl+K, and its cleanup removes the site and the «Πελάτες» record.
The batch import has 17 invented doctors in `scripts/e2e-fixtures/quickstart-folder-17/` (read with the real engine by `quickstart-folder-17.test.ts`) and its own editor steps, `scripts/e2e-steps/qs-folder-17.mjs` (the 17-file batch, then `qsFolderCommandSteps`: the «Εισαγωγή φακέλου…» command on a 4-file folder). `quickstart-folder-mixed.test.ts` reads a mixed-format folder (json, xlsx, docx, csv, a broken file, a duplicate) with the real readers.
