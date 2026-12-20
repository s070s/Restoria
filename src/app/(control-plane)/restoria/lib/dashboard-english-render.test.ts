import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { setUiLanguage } from "@/lib/ui-text";
import { LibraryDialog } from "../components/library-dialog";
import { NewSiteDialog } from "../components/site-dialogs";
import { SitesDashboard } from "../components/sites-dashboard";

/**
 * The dashboard's English audit (RS-EDITOR-EN, with `src/lib/editor-english-render.test.ts`): its screens and the
 * new-site dialog's templates and starting points render with no Greek at all in English (the tab letters «ΕΛ» of the
 * language switch aside); an English entry that exists but is not used where the word is drawn fails here.
 */

afterEach(async () => {
  await setUiLanguage("el");
});

const NOW = Date.parse("2026-10-07T12:00:00.000Z");

/** The Greek text runs of rendered markup, without the language switch's own «ΕΛ» (shown, and in its name «ΕΛ — Greek», UXF2-B7-14). */
function greekRuns(html: string): string[] {
  const text = html.replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<script[\s\S]*?<\/script>/g, " ");
  const runs = [...text.matchAll(/[^<>"=]*[Ͱ-Ͽἀ-῿][^<>"=]*/g)].map((match) => match[0].trim());
  return [...new Set(runs)].filter((run) => run !== "ΕΛ" && run !== "ΕΛ — Greek");
}

test("the dashboard, the new-site dialog with its starting points, and the library dialog have no Greek in English", async () => {
  await setUiLanguage("en");
  const dashboard = renderToStaticMarkup(createElement(SitesDashboard, { initialSites: [], initialTrash: [], now: NOW }));
  assert.deepEqual(greekRuns(dashboard), [], "the dashboard");
  const newSite = renderToStaticMarkup(createElement(NewSiteDialog, { open: true, sites: [], onCancel: () => undefined, onCreated: () => undefined } as never));
  assert.deepEqual(greekRuns(newSite), [], "the new-site dialog");
  for (const start of ["Office example", "Ready template", "Blank site"]) assert.ok(newSite.includes(start), `the starting point «${start}» is named in English`);
  const library = renderToStaticMarkup(createElement(LibraryDialog, { onClose: () => undefined, onChanged: () => undefined }));
  assert.deepEqual(greekRuns(library), [], "the library dialog");
});
