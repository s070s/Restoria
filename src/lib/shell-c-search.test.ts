import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { finderSiteSettings, finderSource } from "@/app/admin/finder-settings";
import { SITE_GROUP_LABELS, type SiteGroup } from "@/app/admin/editor-context";
import { SETTINGS_CARDS } from "@/app/admin/panels";
import { editorMenus } from "@/app/admin/shell/editor-menus";
import { buildEditorCommands, menuCommandId } from "@/app/admin/shell/palette-commands";
import { CommandOption, CommandPalette } from "@/app/admin/ui-kit/command-palette";
import type { FinderTarget } from "@/lib/editor-finder";
import { sectionLockReason } from "@/lib/section-guards";
import { parseContent, type Content } from "@/lib/schema";
import { editorMenuFacts } from "@/lib/test-fixtures/editor-menu-facts";
import { editorShellSource } from "@/lib/test-fixtures/editor-shell-source";

/**
 * Batch shell-c of RS-AUDIT-COMPONENTS (EDITOR-SHELL-05, EDITOR-SHELL-07): the command search (Ctrl K): a page setting takes its field's focus, and a disabled command says why. This file sits in `src/lib/` because that is
 * where the `npm test` globs run it.
 */

const DOCTOR: Content = parseContent(JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8")));
const noop = () => {};
const render = (element: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(element).replace(/<style[^>]*>[\s\S]*?<\/style>/g, "");

function commandsFor(lockReason: string | null, went: FinderTarget[] = []) {
  return buildEditorCommands({
    menus: editorMenus(editorMenuFacts({ lockReason, canRestructure: true, canToggleHidden: lockReason === null })),
    actions: [],
    cards: SETTINGS_CARDS,
    openCard: noop,
    places: finderSource(DOCTOR, "about", "el"),
    goTo: (target) => went.push(target),
  });
}

test("EDITOR-SHELL-05: a page setting found with Ctrl K carries its field, and choosing it asks for that field's focus", () => {
  const went: FinderTarget[] = [];
  const commands = commandsFor(null, went);
  commands.find((command) => command.id === "page-setting:about:pages.seo.title.el")?.run();
  assert.deepEqual(went, [{ kind: "page-setting", slug: "about", name: "Ο ιατρός", field: "pages.seo.title.el" }]);
  // The consumer: the shell turns the target into the «page-field» request the inspector already follows.
  assert.match(editorShellSource(), /case "page-setting":\n\s+openPage\(target\.slug, target\.name\);\n\s+setFocusRequest\(\{ kind: "page-field", slug: target\.slug, field: target\.field,/);
});

test("AUD-09-c-001: Ctrl K lists each address field once, never its English sibling", () => {
  const groups = Object.keys(SITE_GROUP_LABELS) as SiteGroup[];
  const settings = finderSiteSettings(DOCTOR, "el", groups);
  assert.deepEqual(settings.filter((setting) => /^contact\.address\.(street|area|city)En$/.test(setting.path)), []);
  const contactLabels = settings.filter((setting) => setting.group === "contact").map((setting) => setting.label);
  assert.equal(new Set(contactLabels).size, contactLabels.length, "the labels within the contact group are unique");
  assert.ok(settings.some((setting) => setting.path === "contact.address.area"), "the Greek field is still listed");
});

test("EDITOR-SHELL-07: Ctrl K says why «Διαγραφή ενότητας» is disabled, under its label and as its description", () => {
  // The real producer: the home page with one visible section.
  const home = DOCTOR.pages.find((page) => page.slug === "home")!;
  const lastVisible = { ...home, sections: home.sections.slice(0, 1) };
  const reason = sectionLockReason(lastVisible, 0);
  assert.ok(reason, "a lone visible section of the home page is locked");
  const commands = commandsFor(reason);
  const entry = commands.find((command) => command.id === menuCommandId("Επεξεργασία", "Διαγραφή ενότητας"));
  assert.equal(entry?.disabled, true);
  assert.equal(entry?.hint, reason, "the lock reason reaches the palette command");
  // V3-3 review: an empty box never lists a disabled command (typing does), so the row itself is drawn, as the list draws it.
  const html = render(createElement(CommandOption, { command: entry!, id: "palette-option-0", selected: true, query: "", onHover: noop, onRun: noop }));
  assert.match(html, /role="option" aria-selected="true" aria-disabled="true"/, "the row is announced as disabled");
  const described = /aria-describedby="([^"]+)"/.exec(html)?.[1];
  assert.ok(described, "the option names its description");
  assert.match(html, new RegExp(`<span id="${described}" class="kit-palette-hint" aria-hidden="true">${reason.replace(/[.]/g, "\\.")}</span>`));
  // An entry with no reason draws none.
  const plain = render(createElement(CommandPalette, { commands: [{ id: "x", group: "actions", label: "Αποθήκευση", start: true, run: noop }], placeholder: "Αναζήτηση", onClose: noop }));
  assert.doesNotMatch(plain, /kit-palette-hint|aria-describedby/);
});
