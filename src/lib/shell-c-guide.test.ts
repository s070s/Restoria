import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import HelpDialog from "@/app/admin/help-dialogs";
import type { SiteCommands } from "@/app/admin/host";
import { editorMenus, flattenMenus, GUIDE_LABEL, GUIDE_MENU_LABEL, guideSteps } from "@/app/admin/shell/editor-menus";
import { parseContent, type Content } from "@/lib/schema";
import { editorMenuFacts } from "@/lib/test-fixtures/editor-menu-facts";
import { sourceText } from "@/lib/test-fixtures/spec-harness";
import { ENGLISH } from "@/lib/ui-text/english";

/**
 * Batch shell-c of RS-AUDIT-COMPONENTS (EDITOR-SHELL-06): the «Οδηγός» says where the section commands are. This file sits in `src/lib/` because that is
 * where the `npm test` globs run it.
 */

const DOCTOR: Content = parseContent(JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8")));
const noop = () => {};
const render = (element: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(element).replace(/<style[^>]*>[\s\S]*?<\/style>/g, "");

test("EDITOR-SHELL-06: the guide does not say «Περισσότερα» holds the section commands, and says where they are; its English entry follows", () => {
  const flattened = flattenMenus(editorMenus(editorMenuFacts())).map((item) => item.label);
  for (const command of ["Διπλότυπο ενότητας", "Μετακίνηση πάνω", "Απόκρυψη ενότητας", "Διαγραφή ενότητας"]) {
    assert.ok(!flattened.includes(command), `«Περισσότερα» lists «${command}», so the guide could say so; it must not`);
  }
  const guide = render(createElement(HelpDialog, { kind: "guide", mac: false, phone: false, content: DOCTOR, onClose: noop }));
  assert.doesNotMatch(guide, /Περισσότερα» \(⋯\) έχει όλες τις εντολές/);
  assert.match(guide, /μενού ⋮⋮ της γραμμής της στις «Ενότητες», στη γραμμή εργαλείων της στην προεπισκόπηση και στο «Τι θέλετε να αλλάξετε;» \(Ctrl\+K\)/);
  const source = readFileSync(resolve(process.cwd(), "src/app/admin/help-dialogs.tsx"), "utf8");
  const greek = /ui\("(Οι εντολές μιας ενότητας[^"]+)"/.exec(source)?.[1];
  assert.ok(greek && Object.hasOwn(ENGLISH, greek), "the new sentence has its English entry");
});

// --- UXF2-B8-D: the editor's guide and its buttons use the names of the commands they open ---------------------------

const COMMANDS: SiteCommands = {
  newSite: noop,
  openSite: noop,
  duplicateSite: noop,
  renameSite: async () => null,
  deleteSite: noop,
  close: noop,
};

test("UXF2-B8-D B8-25: the guide's second step names the command «Τι λείπει πριν τη δημοσίευση…» in its text and on its button, as the first-open bar does", () => {
  const missing = { count: 2, badgeLabel: "Τι λείπει πριν τη δημοσίευση: 2", refresh: noop, open: noop };
  const steps = guideSteps({ openSettings: noop, commands: { ...COMMANDS, missing }, editorApi: editorMenuFacts().editorApi, readOnly: false, publishBlocked: false });
  // A literal: a site repository keeps this file but not the control plane's `MISSING_LABEL` (site-repo-paths.test.ts);
  // `missing-copy.test.ts` pins the editor's two buttons to that constant.
  assert.equal(steps[1].action?.label, "Τι λείπει πριν τη δημοσίευση…");
  assert.equal(steps[1].text, "Ανοίξτε το «Τι λείπει πριν τη δημοσίευση» και διορθώστε ό,τι τη σταματά.");
  assert.ok(Object.hasOwn(ENGLISH, steps[1].text), "the new step text has its English entry");
  const notices = sourceText("src/app/admin/shell/editor-notices.tsx");
  assert.ok(notices.includes('ui("Τι λείπει πριν τη δημοσίευση…")'), "the first-open bar's button");
  assert.ok(!notices.includes('ui("Τι λείπει")'), "no shorter name on that button");
});

test("UXF2-B8-D B8-27: the help says «παράδειγμα», not «δείγμα» (a sample site is the prospect demo); its English entries follow", () => {
  assert.equal(GUIDE_LABEL, "Βοήθεια: από το παράδειγμα στη δημοσίευση");
  assert.equal(GUIDE_MENU_LABEL, "Βοήθεια: από το παράδειγμα στη δημοσίευση…");
  const description = "Τέσσερα βήματα από το παράδειγμα ως τον ιστότοπο του πελάτη.";
  for (const text of [GUIDE_LABEL, GUIDE_MENU_LABEL, description]) {
    assert.ok(Object.hasOwn(ENGLISH, text), `an English entry for «${text}»`);
  }
  const dialogs = sourceText("src/app/admin/help-dialogs.tsx");
  assert.ok(dialogs.includes(description), "the dialog's sentence follows the title");
  const help = editorMenus(editorMenuFacts({ commands: COMMANDS })).find((menu) => menu.label === "Βοήθεια");
  assert.ok(!help?.items[0]?.label.includes("δείγμα"), "the Help menu's first item has no «δείγμα»");
});

test("UXF2-B8-D B8-22: the editor's site menu offers «Μεταφορά ιστότοπου στον κάδο…», never «Διαγραφή»", () => {
  const labels = flattenMenus(editorMenus(editorMenuFacts({ commands: COMMANDS }))).map((item) => item.label);
  assert.ok(labels.includes("Μεταφορά ιστότοπου στον κάδο…"));
  assert.ok(!labels.some((label) => label.startsWith("Διαγραφή ιστότοπου")));
  assert.equal(ENGLISH["Μεταφορά ιστότοπου στον κάδο…"], "Move site to trash…");
});
