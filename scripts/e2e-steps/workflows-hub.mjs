/**
 * The editor run's step for «Λογαριασμοί και κλειδιά…» (RS-AUTO-01-k): the dashboard's command search finds the command,
 * its dialog opens and shows either the empty-catalogue sentence or the workflows grouped by scope (each with its state
 * word and «Άνοιγμα»), and «Κλείσιμο» closes it. The «Υπενθυμίσεις» card is drawn only while a reminder is due, so the step
 * checks the dashboard still draws and, when the card is there, that it has its heading and buttons.
 *
 * No workflow of the run is registered in the real editor (a fake one would need a test seam in production code), so the
 * step only opens and closes the dialog; the run view and the paste box are covered by the node tests of
 * `lib/workflow-run-model.ts` and `publish/workflow-runner.ts`.
 * `scripts/e2e-editor.mjs` calls it in the desktop scenario with the run, the page and the run's helpers.
 *
 * @param {object} run The run state (`run.config.baseUrl`, …).
 * @param {import("playwright-core").Page} page The editor page.
 * @param {Readonly<Record<string, Function>>} helpers The run's helpers (see `STEP_HELPERS` in e2e-editor.mjs).
 */
const COMMAND = "Λογαριασμοί και κλειδιά…";
const EMPTY_SENTENCE = "Δεν υπάρχουν ακόμη ροές εργασιών για λογαριασμούς και κλειδιά.";
const STATE_WORDS = ["Δεν έχει τρέξει", "Σε εξέλιξη", "Περιμένει εσάς", "Για αργότερα", "Ολοκληρώθηκε", "Απέτυχε"];

export async function workflowsHubSteps(run, page, helpers) {
  const { step, assert, openDialog, closeTop } = helpers;
  const { baseUrl } = run.config;

  await step(run, page, "workflows hub: «Λογαριασμοί και κλειδιά…» opens from the command search, lists the workflows (or says there are none) and closes", async () => {
    await page.goto(`${baseUrl}/restoria`);
    await page.getByRole("heading", { name: "Οι ιστότοποί μου" }).waitFor();
    await page.keyboard.press("Control+K");
    const palette = openDialog(page);
    await palette.getByRole("combobox", { name: "Αναζήτηση εντολών" }).fill("Λογαριασμοί και κλειδιά");
    await palette.getByRole("option", { name: COMMAND, exact: true }).first().click();
    const dialog = openDialog(page);
    await dialog.getByRole("heading", { name: "Λογαριασμοί και κλειδιά", exact: true }).waitFor();
    // The list is read from the route: either the empty sentence, or at least one row with a state word and «Άνοιγμα».
    const empty = dialog.getByText(EMPTY_SENTENCE, { exact: true });
    const rows = dialog.locator(".cp-workflows-list > li");
    await empty.or(rows.first()).waitFor({ timeout: 30_000 });
    if ((await rows.count()) > 0) {
      const text = (await rows.first().innerText()).replace(/\s+/g, " ");
      assert(STATE_WORDS.some((word) => text.includes(word)), `the first workflow row has no state word: «${text}»`);
      assert((await rows.first().getByRole("button", { name: /^Άνοιγμα/ }).count()) === 1, "the first workflow row has no «Άνοιγμα» button");
    }
    assert((await dialog.getByRole("alert").count()) === 0, "the workflows dialog shows a problem line");
    await closeTop(page);
    await dialog.waitFor({ state: "detached" });
  });

  await step(run, page, "workflows hub: the dashboard draws, and the «Υπενθυμίσεις» card, when due, has its heading and its buttons", async () => {
    await page.goto(`${baseUrl}/restoria`);
    await page.getByRole("heading", { name: "Οι ιστότοποί μου" }).waitFor();
    const card = page.locator("section", { has: page.getByRole("heading", { name: "Υπενθυμίσεις", exact: true }) });
    if ((await card.count()) > 0) {
      assert((await card.getByRole("button", { name: "Το έκανα" }).count()) > 0, "the reminders card has no «Το έκανα» button");
      assert((await card.getByRole("button", { name: "Απόκρυψη μέχρι την επόμενη φορά" }).count()) > 0, "the reminders card has no «Απόκρυψη…» button");
    }
  });
}
