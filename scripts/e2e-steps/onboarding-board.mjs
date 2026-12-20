/**
 * The editor run's step for «Πίνακας παράδοσης» (RS-ONBOARD-07, branch `feat/onboard-07-board`): right after «Νέος πελάτης…»
 * made a client and his site (before anything is published), the dashboard's board lists him with «Λογαριασμός Cloudflare»
 * as his first open step, held by the Doctor, waiting «σήμερα», and the row's button opens his guide.
 *
 * `scripts/e2e-editor.mjs` calls it from `clientRecordSteps` with the run, the page, the run's helpers and the client the
 * step before made (his site's folder and his name).
 *
 * @param {object} run The run state (`run.config.baseUrl`, …).
 * @param {import("playwright-core").Page} page The editor page.
 * @param {Readonly<Record<string, Function>>} helpers The run's helpers (see `STEP_HELPERS` in e2e-editor.mjs).
 * @param {{ slug: string, name: string }} client The new client: his site's folder and his name.
 */
export async function onboardingBoardSteps(run, page, helpers, client) {
  const { step, assert, openDialog, closeTop } = helpers;
  const { baseUrl } = run.config;

  await step(run, page, "onboarding board: the new client is listed with «Λογαριασμός Cloudflare» as his first open step, held by the Doctor, and the row opens his guide", async () => {
    await page.goto(`${baseUrl}/restoria`);
    const row = page.locator(`[data-onboarding-board] [data-board-slug="${client.slug}"]`);
    await row.waitFor({ timeout: 30_000 });
    assert((await row.getAttribute("data-board-step")) === "account", `the first open step is «${await row.getAttribute("data-board-step")}»`);
    assert((await row.getAttribute("data-board-holder")) === "doctor", `the step is held by «${await row.getAttribute("data-board-holder")}»`);
    const text = (await row.innerText()).replace(/\s+/g, " ");
    for (const expected of [client.name, "Λογαριασμός Cloudflare", "ο ιατρός", "σήμερα"]) {
      assert(text.includes(expected), `the board row does not say «${expected}»: «${text}»`);
    }
    await row.getByRole("button", { name: /^Άνοιγμα οδηγού/ }).click();
    const guide = openDialog(page);
    await guide.getByText("Οδηγός παράδοσης", { exact: true }).first().waitFor();
    await closeTop(page);
  });
}
