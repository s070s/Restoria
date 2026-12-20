/**
 * The editor run's steps for the import of a folder of data files (RS-QS-FOLDER-17, branch `feat/qs-folder-17`):
 * «Εισαγωγή αρχείου γρήγορης έναρξης…» pointed at a folder that holds 17 quick-start .json files (invented doctors, in
 * `scripts/e2e-fixtures/quickstart-folder-17/`) makes one new draft site per file:
 *
 * 1. The folder is picked with the dialog's folder input; the note says 17 files become 17 sites; «Έλεγχος αρχείων»
 *    lists all 17 with their doctor and the folder each would get; «Δημιουργία 17 ιστοτόπων» makes them one after the
 *    other, and the list ends with 17 «Δημιουργήθηκε» and a link to each site's editor.
 * 2. Every new site is a hidden draft (`identity.noindex`) that holds its doctor's name, and opens in the editor showing it.
 *
 * Then `qsFolderCommandSteps` (RS-QS-FOLDER-UI-h) tries the command of its own: «Νέος ιστότοπος…» → «Εισαγωγή φακέλου…» opens the
 * system folder picker at once, a folder of 4 files (3 doctors and a broken one) lists 3 «Θα δημιουργηθεί» and 1
 * «Παραλείπεται», one row is unticked, and «Δημιουργία 2 ιστοτόπων» ends with the made-and-skipped line and two editor links.
 *
 * The run copies the fixture folder into its temp folder (E2E_TEMP_DIR, else beside the screenshots) with each file's
 * `site.folder` set to `e2e-qs<letter>-<stamp>`, so the sites are the run's own: the run's cleanup removes them and the
 * «Πελάτες» records they made, and a second run never meets a folder of the first. The copy is removed at the end.
 * `scripts/e2e-editor.mjs` calls it in the desktop scenario with the run, the page and the run's helpers.
 *
 * @param {object} run The run state (`run.config.baseUrl`, `run.stamp`, `run.created`, `run.clients`, …).
 * @param {import("playwright-core").Page} page The editor page.
 * @param {Readonly<Record<string, Function>>} helpers The run's helpers (see `STEP_HELPERS` in e2e-editor.mjs).
 */
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const FIXTURE_FOLDER = fileURLToPath(new URL("../e2e-fixtures/quickstart-folder-17/", import.meta.url));
const FOLDER_NAME = "quickstart-folder-17";
const SITE_COUNT = 17;
/** Seventeen creations one after the other, each reading and writing a whole site. */
const BATCH_TIMEOUT_MS = 300_000;

/** The dialog's own «Κλείσιμο» under the list; the «X» in its head, which every centred dialog has (RS-UI-E05), has the same name. */
const footerClose = (dialog) => dialog.locator(".admin-dialog-actions").getByRole("button", { name: "Κλείσιμο", exact: true });

/** The text as the page may show it: no accents, lower case (a heading may be set in capitals, which drops Greek accents). */
const plain = (text) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export async function qsFolder17Steps(run, page, helpers) {
  const { step, assert, api, waitUntil, waitForPreview, readDraft, listClientRecords, openImportDialog, testSlug } = helpers;
  const { baseUrl } = run.config;
  const scratch = process.env.E2E_TEMP_DIR ? resolve(process.env.E2E_TEMP_DIR, run.stamp, "qs-folder-17") : join(run.shotDir, "qs-folder-17-files");
  const pickedFolder = join(scratch, FOLDER_NAME);
  mkdirSync(pickedFolder, { recursive: true });

  try {
    // The fixture files with the run's own folder names: file `index` → `e2e-qs<a…q>-<stamp>`.
    const doctors = readdirSync(FIXTURE_FOLDER)
      .filter((name) => name.endsWith(".json"))
      .sort()
      .map((name, index) => {
        const file = JSON.parse(readFileSync(join(FIXTURE_FOLDER, name), "utf8"));
        const slug = testSlug(`qs${String.fromCharCode(97 + index)}`, run.stamp);
        file.values["site.folder"] = slug;
        writeFileSync(join(pickedFolder, name), `${JSON.stringify(file, null, 2)}\n`);
        return { name, slug, doctor: file.values["doctor.name"].el };
      });
    assert(doctors.length === SITE_COUNT, `the fixture folder holds ${doctors.length} files, not ${SITE_COUNT}`);
    // Registered before anything is made, so the run's cleanup removes whatever a failed step left.
    for (const { slug } of doctors) run.created.add(slug);

    /** The «Πελάτες» records the 17 sites made, noted for the run's cleanup. */
    const noteClientRecords = async () => {
      const slugs = new Set(doctors.map(({ slug }) => slug));
      for (const client of (await listClientRecords(page)).filter((record) => slugs.has(record.siteSlug))) run.clients.add(client.id);
    };

    await step(run, page, "quickstart folder: a folder of 17 data files is checked file by file, and «Δημιουργία 17 ιστοτόπων» makes 17 sites that the list links to", async () => {
      try {
        const dialog = await openImportDialog(page, baseUrl);
        await dialog.locator('input[data-quickstart="folder"]').setInputFiles(pickedFolder);
        await dialog.getByText(`Ο φάκελος έχει ${SITE_COUNT} αρχεία γρήγορης έναρξης`, { exact: false }).waitFor();
        assert((await dialog.getByText("χρησιμοποιείται το", { exact: false }).count()) === 0, "the dialog still says only one file of the folder is used");
        assert((await dialog.getByRole("button", { name: "Έλεγχος αρχείου", exact: true }).count()) === 0, "the single file's check button is shown for a folder of several");

        await dialog.getByRole("button", { name: "Έλεγχος αρχείων", exact: true }).click();
        await dialog.getByRole("heading", { name: "Τι βρέθηκε", exact: true }).waitFor({ timeout: BATCH_TIMEOUT_MS });
        await dialog.getByRole("status").filter({ hasText: `Και τα ${SITE_COUNT} αρχεία γίνονται ιστότοποι.` }).waitFor({ timeout: BATCH_TIMEOUT_MS });
        const rows = dialog.locator(".cp-qs-table tbody tr");
        assert((await rows.count()) === SITE_COUNT, `the list shows ${await rows.count()} files, not ${SITE_COUNT}`);
        for (const { name, slug, doctor } of doctors) {
          const row = dialog.locator(".cp-qs-table tbody tr").filter({ has: page.locator("th", { hasText: name }) });
          const text = await row.innerText();
          assert(text.includes(doctor), `the row of ${name} does not show ${doctor}: ${text}`);
          assert(text.includes(slug), `the row of ${name} does not show the folder ${slug}: ${text}`);
          assert(text.includes("Θα δημιουργηθεί"), `the row of ${name} is not creatable: ${text}`);
        }

        await dialog.getByRole("button", { name: `Δημιουργία ${SITE_COUNT} ιστοτόπων`, exact: true }).click();
        await dialog.getByRole("status").filter({ hasText: `Δημιουργήθηκαν ${SITE_COUNT} από τους ${SITE_COUNT} ιστοτόπους.` }).waitFor({ timeout: BATCH_TIMEOUT_MS });
        assert((await dialog.locator(".cp-qs-table tbody tr", { hasText: "Δημιουργήθηκε" }).count()) === SITE_COUNT, "not every row says «Δημιουργήθηκε»");
        assert((await dialog.locator(".cp-qs-table tbody a").count()) === SITE_COUNT, "not every made site has a link to its editor");
        assert((await footerClose(dialog).count()) === 1, "the dialog has no «Κλείσιμο» after the batch");
        await footerClose(dialog).click();
      } finally {
        await noteClientRecords();
      }
    });

    await step(run, page, "quickstart folder: each of the 17 new sites is a hidden draft that holds its doctor's name, and its editor shows it", async () => {
      for (const { slug, doctor } of doctors) {
        const draft = await readDraft(page, slug);
        assert(JSON.stringify(draft.base).includes(doctor), `${slug} does not hold ${doctor}`);
        assert(draft.base.identity?.noindex === true, `${slug} is not hidden from search engines`);
      }
      const listed = await api(page, "GET", "/restoria/api/sites");
      assert(listed.status === 200, `the sites list answered ${listed.status}`);
      const listedSlugs = new Set((listed.json?.sites ?? []).map((site) => site.slug));
      for (const { slug } of doctors) assert(listedSlugs.has(slug), `${slug} is not in the sites list`);
      for (const { slug, doctor } of doctors) {
        await page.goto(`${baseUrl}/restoria/sites/${slug}`);
        const frame = await waitForPreview(page);
        const surname = plain(doctor.split(" ").at(-1));
        await waitUntil(async () => plain(await frame.locator("body").innerText()).includes(surname), `the editor of ${slug} to show ${doctor}`, 30_000);
      }
    });
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
  await qsFolderCommandSteps(run, page, helpers);
}

const COMMAND_FOLDER_NAME = "quickstart-folder-command";
const COMMAND_FILE_COUNT = 3;

/**
 * The «Εισαγωγή φακέλου…» command on a folder of the first three fixture doctors plus `broken.json` (a `{`): the sites
 * are the run's own (`e2e-qf<letter>-<stamp>`, list names `E2E φάκελος <letter> <stamp>`: the 17 sites made just before
 * hold the doctors' own names, and a name that a site has skips its file).
 */
export async function qsFolderCommandSteps(run, page, helpers) {
  const { step, assert, api, openDialog, listClientRecords, testSlug } = helpers;
  const { baseUrl } = run.config;
  const scratch = process.env.E2E_TEMP_DIR ? resolve(process.env.E2E_TEMP_DIR, run.stamp, "qs-folder-command") : join(run.shotDir, "qs-folder-command-files");
  const pickedFolder = join(scratch, COMMAND_FOLDER_NAME);
  mkdirSync(pickedFolder, { recursive: true });

  try {
    const doctors = readdirSync(FIXTURE_FOLDER)
      .filter((name) => name.endsWith(".json"))
      .sort()
      .slice(0, COMMAND_FILE_COUNT)
      .map((name, index) => {
        const letter = String.fromCharCode(97 + index);
        const file = JSON.parse(readFileSync(join(FIXTURE_FOLDER, name), "utf8"));
        const slug = testSlug(`qf${letter}`, run.stamp);
        file.values["site.folder"] = slug;
        file.values["site.listName"] = `E2E φάκελος ${letter} ${run.stamp}`;
        writeFileSync(join(pickedFolder, name), `${JSON.stringify(file, null, 2)}\n`);
        return { name, slug };
      });
    writeFileSync(join(pickedFolder, "broken.json"), "{");
    assert(doctors.length === COMMAND_FILE_COUNT, `the fixture folder gave ${doctors.length} doctors, not ${COMMAND_FILE_COUNT}`);
    // Registered before anything is made, so the run's cleanup removes whatever a failed step left.
    for (const { slug } of doctors) run.created.add(slug);
    const [first, second, third] = doctors;

    const noteClientRecords = async () => {
      const slugs = new Set(doctors.map(({ slug }) => slug));
      for (const client of (await listClientRecords(page)).filter((record) => slugs.has(record.siteSlug))) run.clients.add(client.id);
    };

    await step(run, page, "quickstart folder command: «Νέος ιστότοπος…» → «Εισαγωγή φακέλου…» opens the folder picker, lists 3 files to create and 1 skipped, and an unticked one is left out", async () => {
      try {
        await page.goto(`${baseUrl}/restoria`);
        const newSite = page.getByRole("button", { name: "Νέος ιστότοπος…", exact: true }).first();
        await newSite.waitFor();
        const chooser = page.waitForEvent("filechooser");
        await newSite.click();
        await page.getByRole("menuitem", { name: "Εισαγωγή φακέλου…", exact: true }).click();
        await (await chooser).setFiles(pickedFolder);

        const dialog = openDialog(page);
        await dialog.getByRole("heading", { name: "Εισαγωγή φακέλου", exact: true }).waitFor();
        // The folder is checked without a click.
        await dialog.getByRole("heading", { name: "Τι βρέθηκε", exact: true }).waitFor({ timeout: BATCH_TIMEOUT_MS });
        const rows = dialog.locator(".cp-qs-table tbody tr");
        assert((await rows.count()) === COMMAND_FILE_COUNT + 1, `the list shows ${await rows.count()} files, not ${COMMAND_FILE_COUNT + 1}`);
        const rowOf = (name) => dialog.locator(".cp-qs-table tbody tr").filter({ has: page.locator("th", { hasText: name }) });
        for (const { name } of doctors) assert((await rowOf(name).innerText()).includes("Θα δημιουργηθεί"), `${name} is not creatable: ${await rowOf(name).innerText()}`);
        const broken = await rowOf("broken.json").innerText();
        assert(broken.includes("Παραλείπεται"), `broken.json is not skipped: ${broken}`);

        await dialog.getByLabel(`Δημιουργία του ${third.name}`).uncheck();
        await dialog.getByRole("button", { name: "Δημιουργία 2 ιστοτόπων", exact: true }).waitFor();
        assert((await rowOf(third.name).innerText()).includes("Δεν επιλέχθηκε."), "the unticked row does not say «Δεν επιλέχθηκε.»");

        await dialog.getByRole("button", { name: "Δημιουργία 2 ιστοτόπων", exact: true }).click();
        await dialog
          .getByRole("status")
          .filter({ hasText: "Δημιουργήθηκαν 2 από τους 2 ιστοτόπους. Παραλείφθηκαν 2 αρχεία· ο λόγος για το καθένα είναι στη λίστα." })
          .waitFor({ timeout: BATCH_TIMEOUT_MS });
        assert((await dialog.locator(".cp-qs-table tbody a").count()) === 2, "the two made sites do not both have a link to their editor");
        await footerClose(dialog).click();

        const listed = await api(page, "GET", "/restoria/api/sites");
        const listedSlugs = new Set((listed.json?.sites ?? []).map((site) => site.slug));
        assert(listedSlugs.has(first.slug) && listedSlugs.has(second.slug), "the two ticked files did not make their sites");
        assert(!listedSlugs.has(third.slug), "the unticked file made a site");
        // Never made, so the cleanup has nothing of it to remove (and no «not found there» line to print).
        run.created.delete(third.slug);
      } finally {
        await noteClientRecords();
      }
    });
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
