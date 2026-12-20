# Packaging a copy for a colleague (plan 39 task 7)

Colleagues get a zip, never access to the `restoria95/Restoria` repository. From a clean checkout of `main`, once CI
passed on that commit:

```powershell
npm run package-editor        # writes dist\Restoria-Editor-<yyyy-mm-dd>.zip
npm run package-editor -- --allow-dirty   # the same, with uncommitted changes to tracked files
```

- **What goes in:** the files `git ls-files` lists, minus `.git`, `.claude/`, `.github/`, `data/`, `node_modules/`,
  every `.env*`, `.dev.vars*`, key and database files, any `secrets.json` and the agent instructions `CLAUDE.md`
  and `AGENTS.md` (the rules are `isPackagedFile()` in
  `scripts/package-editor-files.mjs`, tested in `src/lib/package-editor.test.ts`), plus `LICENSE` when the file
  exists and `restoria-packaged.json` (`{ commit, packagedAt, dirty }`). `.cmd` and `.ps1` files get Windows line
  endings. The script **refuses** to build the zip while tracked files have uncommitted changes, so a copy always
  matches the commit its marker names; `--allow-dirty` builds it anyway (with a warning, `dirty: true`).
- **The engine bundle (plan 53, OPS-001):** the zip also holds `restoria-engine.bundle`, a `git bundle` of `main`
  (about 40 MB). A colleague's copy has no `.git` and cannot reach the private engine repository, so «Πρώτη
  δημοσίευση…», «Αναβάθμιση μηχανής…/όλων…» and «N αλλαγές πίσω» read the engine from it: the editor copies the bundle's
  `main` into `<RESTORIA_DATA_DIR>\engine.git` (`publish/engine-source.ts`) and works there. A newer zip brings a newer
  bundle, so updating the colleague is also how his sites get the newer engine. Because the bundle carries `main`,
  the script **refuses** on any other branch, and it **refuses** unless CI passed on the commit (one read-only
  `gh api …/check-runs` as the owner account of the engine repository when `gh` holds a key for it, else as your default `gh` login, the same rule as the upgrade's CI gate, plan 45 E1). A colleague's
  upgrade therefore asks GitHub nothing about the engine: its CI was checked when the zip was made.
- **Why our own zip writer:** `git archive | tar` and Compress-Archive mangle Greek names such as
  `docs/owner/ΟΔΗΓΟΣ-ΔΙΑΧΕΙΡΙΣΗΣ/`; `scripts/zip-writer.mjs` writes UTF-8 names (checked by listing the zip with
  .NET's `ZipFile` and by `Expand-Archive`).
- **The colleague's steps:** unzip anywhere (for example `C:\Restoria`), double-click `Restoria.cmd`, answer the
  messages (installs Node, Git and GitHub CLI when missing, signs in to GitHub, installs the program files once),
  and accept the Desktop icon. He uses his own GitHub login and his own Cloudflare key (`ACCESS-MODEL.md`); the
  package contains no key of yours.
- **Updating a colleague:** send the new zip. He closes the editor, deletes the old program folder (or renames it),
  and extracts the new zip into an empty folder of the same name; then he double-clicks `Restoria.cmd` as the first
  time. Never extract over the old folder: extracting does not delete the files a newer version removed, and one
  stale page is enough to stop the editor's build (plan 53, OPS-006). His data is not in that folder
  (`%USERPROFILE%\Restoria-data\`, see the table above), so nothing of his is lost. The launcher sees that
  `node_modules` is missing or no longer matches `package-lock.json` and offers `npm ci` by itself
  (`scripts/installed-packages.mjs`), and the editor builds itself again on that start.
