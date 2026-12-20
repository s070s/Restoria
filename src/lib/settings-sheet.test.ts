import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { createElement, createRef } from "react";
import { SITE_GROUP_LABELS } from "@/app/admin/editor-context";
import type { EditorHost } from "@/app/admin/host";
import { MachineTranslation } from "@/app/admin/machine-translation";
import { untranslatedTexts } from "@/lib/translation-review";
import type { PanelProps } from "@/app/admin/panels/panel-props";
import { invalidFieldPlace } from "@/app/admin/invalid-field";
import type { Notice } from "@/app/admin/shell/shell-types";
import { cardOfTab, preferredMatch, SETTINGS_CARDS, textMatchesQuery } from "@/app/admin/panels/settings-cards";
import { SiteSettingsSheet } from "@/app/admin/panels/site-settings-sheet";
import type { Content } from "@/lib/schema";
import type { SaveState } from "@/lib/save-policy";
import { DOCTOR_EXAMPLE, editorHtml, loadContent } from "@/lib/test-fixtures/spec-harness";

/**
 * «Ρυθμίσεις ιστότοπου» (plan 62 Phase 5, PHASE5 §1.3): the cards in their order, under their names, all open, with
 * the hooks the shell, the command search and the e2e use; the read-only locks; the search's word match.
 */

const DOCTOR = loadContent(DOCTOR_EXAMPLE);
const OWNER_HOST: EditorHost = { mode: "local", base: "/restoria/sites/dr-a", readOnly: false, siteName: null };

/** The panel props the sheet reads, as the shell would hand them on the «Ιστότοπος» tab. */
function panelProps(content: Content): PanelProps {
  const noop = () => undefined;
  return {
    panes: { tab: "site", siteFocus: null, onSiteFocusHandled: noop, blockFocus: null, onBlockFocusHandled: noop, effectiveDevice: "desktop" },
    pages: {},
    siteMedia: { committedMedia: [], knownMediaPaths: new Set<string>(), uploadLocal: async () => [] },
    content,
    locale: "el",
    advanced: false,
    setAdvanced: noop,
    activeBlockId: null,
    setActiveBlockId: noop,
    openBlock: noop,
  } as unknown as PanelProps;
}

/** The sheet as the server draws it; `allCardsOpen` (the default here) shows every card, else only the one the shell opens it at (UXF-14). */
function sheet(content: Content, readOnly = false, notice: Notice | null = null, extra: { allCardsOpen?: boolean; tab?: "site" | "style"; saveState?: SaveState } = {}): string {
  const noop = () => undefined;
  const { allCardsOpen = true, tab = "site", saveState = "clean" } = extra;
  const props = panelProps(content);
  const panes = { ...props.panes, tab };
  return editorHtml(createElement(SiteSettingsSheet, { ...props, panes, onClose: noop, notice, saveFailure: null, saveState, allCardsOpen, noticeActionRef: createRef<HTMLButtonElement>() }), {
    readOnly,
    host: { ...OWNER_HOST, readOnly },
    setContent: noop,
    commit: noop,
    announce: noop,
    openSiteGroup: noop,
    dialogs: { confirm: async () => false, prompt: async () => null, typeToConfirm: async () => false },
  });
}

/** The cards in document order: id, site group, heading text. */
function cards(html: string) {
  return [...html.matchAll(/<section id="site-settings-([^"]+)" class="settings-card" data-settings-card="([^"]+)"(?: data-site-group="([^"]+)")?[^>]*><h3[^>]*><button[^>]*>([^<]+)</g)].map(
    (match) => ({ id: match[1], card: match[2], group: match[3] ?? null, title: match[4].replace(/&amp;/g, "&") }),
  );
}

test("the cards: one per former tab and site group, by how often they are opened («Ιατρείο» first, «Ανακοίνωση» near the end)", () => {
  assert.deepEqual(
    SETTINGS_CARDS.map((card) => card.id),
    ["practice", "contact", "identity", "presence", "rating", "style", "media", "forms", "blocks", "chrome", "mobileBar", "announcement", "advanced"],
  );
  for (const card of SETTINGS_CARDS) {
    if (card.id in SITE_GROUP_LABELS) assert.equal(card.label, SITE_GROUP_LABELS[card.id as keyof typeof SITE_GROUP_LABELS], card.id);
  }
  assert.deepEqual(SETTINGS_CARDS.slice(5, 9).map((card) => card.label), ["Στυλ", "Πολυμέσα", "Φόρμες", "Κοινές ενότητες"]);
  // UX-027: the sheet opens on «Ιατρείο»; the announcement, which the task bar has a button for, is behind the look and the libraries.
  assert.equal(SETTINGS_CARDS[0].label, "Ιατρείο");
  assert.ok(SETTINGS_CARDS.findIndex((card) => card.id === "announcement") > SETTINGS_CARDS.findIndex((card) => card.id === "blocks"));
  // Every site group has its card: a jump to any group lands on one.
  for (const group of Object.keys(SITE_GROUP_LABELS)) assert.ok(SETTINGS_CARDS.some((card) => card.id === group), group);
});

/** The card bodies drawn in `html` (UXF-14: one per open card). */
function drawnBodies(html: string): number {
  return html.split('class="settings-card-body"').length - 1;
}

test("UXF-14: the cards are an accordion: only the open card draws its body, the others a closed heading", () => {
  const html = sheet(DOCTOR, false, null, { allCardsOpen: false });
  assert.equal(drawnBodies(html), 1, "one card body in the document");
  assert.deepEqual(
    [...html.matchAll(/data-settings-card="([^"]+)"[^>]*>(?:(?!<section).)*?aria-expanded="(true|false)"/g)].map((match) => `${match[1]}=${match[2]}`),
    SETTINGS_CARDS.map((card) => `${card.id}=${card.id === "practice"}`),
    "«Ιατρείο» is open on «Ιστότοπος», the rest are closed",
  );
  // Every card still has its heading and its hint, so the search can read them without drawing the bodies.
  assert.equal(cards(html).length, SETTINGS_CARDS.length);
  assert.ok(html.includes("Οι κοινές ενότητες μοιράζονται"), "a closed card keeps its hint");
  assert.ok(!html.includes('data-machine-translation'), "«Ταυτότητα» is closed: its body is not drawn");
});

test("UXF2-B4-L: inside a card (an h3) the group titles are h4, so the outline never repeats a level", () => {
  const html = sheet(DOCTOR);
  assert.ok(html.includes('class="field-subgroup-title"'), "the cards draw group titles");
  assert.ok(!/<h3[^>]*class="field-subgroup-title"/.test(html), "no group title at level 3 in the sheet");
  // «Επικοινωνία»: its hours' heading is an h4 beside the card's other group titles.
  assert.match(html, /<h4 class="field-subgroup-title">Ωράριο λειτουργίας<\/h4>/);
});

test("UXF2-B4-L review: the sheet's outline, every card open, never goes more than one level down at a time", () => {
  const levels = [...sheet(DOCTOR).matchAll(/<h([1-6])[\s>]/g)].map((match) => Number(match[1]));
  assert.ok(levels.length > 20, "the open cards draw their headings");
  levels.forEach((level, index) => {
    const before = index === 0 ? 1 : levels[index - 1];
    assert.ok(level <= before + 1, `heading ${index}: h${before} then h${level}`);
  });
});

test("UXF-14: the sheet opens at the card of the tab it was asked for", () => {
  const html = sheet(DOCTOR, false, null, { allCardsOpen: false, tab: "style" });
  assert.equal(drawnBodies(html), 1);
  assert.match(html, /data-settings-card="style"[^>]*><h3[^>]*><button[^>]*aria-expanded="true"/);
});

test("UXF-14: the head shows the save status always, and a «Μετάβαση σε…» list stands ready for a narrow screen", () => {
  // UXF-14 review: no role="status" on the chip, or every autosave would be read aloud; a failure has the footer's alert.
  assert.match(sheet(DOCTOR), /class="settings-save-chip" data-save-state="clean">Αποθηκεύτηκε</);
  assert.match(sheet(DOCTOR, false, null, { saveState: "saving" }), /data-save-state="saving">Αποθήκευση…</);
  assert.match(sheet(DOCTOR, false, null, { saveState: "error" }), /data-save-state="error">Δεν αποθηκεύτηκε</);
  const html = sheet(DOCTOR);
  const jump = html.slice(html.indexOf('class="admin-dialog-field settings-jump"'), html.indexOf('class="admin-dialog-field settings-search"'));
  assert.ok(jump.includes("Μετάβαση σε…"), "the list is named");
  assert.equal(jump.split("<option").length - 1, SETTINGS_CARDS.length + 1, "its placeholder and one entry per card");
  assert.ok(html.indexOf("settings-jump") < html.indexOf("settings-search"), "above the search, not behind it");
});

test("a tab opens the sheet at its card", () => {
  assert.equal(cardOfTab("pages"), null);
  assert.equal(cardOfTab("site"), "practice", "«Ρυθμίσεις ιστότοπου» opens on «Ιατρείο»");
  for (const tab of ["style", "media", "forms", "blocks"] as const) {
    assert.equal(cardOfTab(tab), tab);
  }
});

test("the sheet draws every card open, in order, with its hooks; no nested <details>", () => {
  const html = sheet(DOCTOR);
  const drawn = cards(html);
  assert.deepEqual(drawn.map((card) => card.id), SETTINGS_CARDS.map((card) => card.id));
  for (const card of drawn) {
    assert.equal(card.card, card.id);
    const isGroup = card.id in SITE_GROUP_LABELS;
    assert.equal(card.group, isGroup ? card.id : null, `${card.id}: data-site-group only on a site group`);
  }
  assert.deepEqual(drawn.map((card) => card.title), SETTINGS_CARDS.map((card) => card.label));
  assert.ok(!html.includes('class="editor-details"'), "no group is a closed <details> any more");
  assert.match(html, /placeholder="Αναζήτηση ρυθμίσεων…"/);
  assert.match(html, /<nav class="settings-index" aria-label="Ομάδες ρυθμίσεων">/);
  // The translator sits in «Ταυτότητα» on a writable site.
  const identity = html.slice(html.indexOf('id="site-settings-identity"'), html.indexOf('id="site-settings-presence"'));
  assert.ok(identity.includes("data-machine-translation"), "«Αυτόματη μετάφραση» in the identity card");
});

test("the sheet takes undo and carries the last notice with «Αναίρεση» in its footer; the page's notice line is inert behind it", () => {
  const notice: Notice = { kind: "info", text: "Η φόρμα «Επικοινωνία» αφαιρέθηκε.", action: { label: "Αναίρεση", run: () => undefined }, doc: DOCTOR };
  const html = sheet(DOCTOR, false, notice);
  assert.match(html, /<dialog[^>]*data-undo-sheet=""/, "the sheet is marked: Ctrl+Z and Ctrl+Y act in it");
  const footer = html.slice(html.indexOf('class="admin-dialog-footer"'));
  assert.match(footer, /<p class="settings-notice editor-notice-info">Η φόρμα «Επικοινωνία» αφαιρέθηκε\.<button[^>]*>Αναίρεση<\/button><\/p>/);
  // UXF-14 (R-094): the close button is «Κλείσιμο» (as the head's ✕ and the menu's), no longer «Τέλος».
  assert.ok(footer.indexOf("Αναίρεση") < footer.indexOf("Κλείσιμο"), "next to «Κλείσιμο»");
  assert.ok(!footer.includes("Τέλος"));
  assert.ok(!sheet(DOCTOR).includes("settings-notice\""), "no notice, no line");
  // A warning or an error looks here as it does in the bar (same class, same colours).
  const warning = sheet(DOCTOR, false, { kind: "warn", text: "Προσοχή.", doc: DOCTOR });
  assert.match(warning, /<p class="settings-notice editor-notice-warn">Προσοχή\./);
  // A live region of its own: the page's region is inert under the modal sheet, so announcements go here.
  assert.match(html, /aria-live="polite" data-dialog-announcer=""/);
});

test("UX-027: the social links are in «Διαδίκτυο», not in «Επικοινωνία & ωράριο»; a refused social link leads to «Διαδίκτυο»", () => {
  const html = sheet(DOCTOR);
  const part = (id: string, next: string) => html.slice(html.indexOf(`id="site-settings-${id}"`), html.indexOf(`id="site-settings-${next}"`));
  const contact = part("contact", "identity");
  const presence = part("presence", "rating");
  assert.ok(contact.includes("Τηλέφωνο") && !contact.includes("Σύνδεσμος LinkedIn"), "the contact card has no social link");
  assert.ok(presence.includes("Σύνδεσμος LinkedIn") && presence.includes("Σύνδεσμος Facebook"), "the presence card has them");
  const place = invalidFieldPlace(DOCTOR, ["contact", "socials", "linkedin"], "el");
  assert.deepEqual(place?.target, { kind: "site-group", group: "presence", field: "contact.socials.linkedin" });
  assert.equal(invalidFieldPlace(DOCTOR, ["contact", "phone"], "el")?.target.kind === "site-group" && (invalidFieldPlace(DOCTOR, ["contact", "phone"], "el")?.target as { group: string }).group, "contact");
});

test("UXF-34 review L7: a refused «Παραλήπτης φόρμας» leads to the Φόρμες tab, where the field now sits", () => {
  for (const path of [["integrations", "formDelivery", "recipient"], ["integrations", "formDelivery", "enabled"]]) {
    const place = invalidFieldPlace(DOCTOR, path, "el");
    assert.equal(place?.where, "στις «Ρυθμίσεις ιστότοπου» → «Φόρμες»", path.join("."));
    assert.deepEqual(place?.target, { kind: "tab", tab: "forms" });
  }
  assert.equal(invalidFieldPlace(DOCTOR, ["integrations", "calcom", "username"], "el"), null, "an integration the editor has no place for stays without one");
});

test("a read-only site: every card's forms are locked, the JSON switch is not", () => {
  const html = sheet(DOCTOR, true);
  const advanced = html.slice(html.indexOf('id="site-settings-advanced"'));
  const afterLastLock = advanced.slice(advanced.lastIndexOf("</fieldset>"));
  assert.ok(afterLastLock.includes("Δεδομένα JSON"), "the switch is outside the lock");
  assert.ok(!html.includes("data-machine-translation"), "a linked site translates nothing");
  for (const card of ["identity", "contact", "announcement", "advanced"]) {
    const start = html.indexOf(`id="site-settings-${card}"`);
    // 1500 (was 600): a card's heading is now a toggle button with its icon, ahead of the hint and the lock.
    assert.ok(html.slice(start, start + 1500).includes('<fieldset class="editor-lock" disabled="">'), card);
  }
});

test("the search: every typed word, case and accents ignored; a blank search matches all", () => {
  assert.ok(textMatchesQuery("Επικοινωνία & ωράριο Τηλέφωνο", "τηλεφωνο"));
  assert.ok(textMatchesQuery("Επικοινωνία & ωράριο Τηλέφωνο", "ΩΡΑΡΙΟ  τηλ"));
  assert.ok(!textMatchesQuery("Επικοινωνία & ωράριο", "ωράριο instagram"));
  assert.ok(textMatchesQuery("anything", "   "));
});

test("AUD-09-a-001: the search brings the card whose heading matches, else a field label, else help text", () => {
  assert.equal(preferredMatch([]), null);
  const help = { id: "practice" as const, headingHit: false, labelHit: false };
  const label = { id: "contact" as const, headingHit: false, labelHit: true };
  const heading = { id: "identity" as const, headingHit: true, labelHit: false };
  assert.equal(preferredMatch([help, label, heading]), "identity");
  assert.equal(preferredMatch([help, label]), "contact");
  assert.equal(preferredMatch([help]), "practice");
});

test("EDITOR-PANELS-12: a keystroke in one card does not redraw the memo'd panels of the others", () => {
  const sheet = readFileSync(resolve(process.cwd(), "src/app/admin/panels/site-settings-sheet.tsx"), "utf8");
  // The blocks library gets the same `formIds` array until the forms change.
  assert.match(sheet, /const formIds = useMemo\(\(\) => content\.forms\.map\(\(form\) => form\.id\), \[content\.forms\]\);/);
  // The style tab's removal callback no longer depends on the document, so the memo'd StyleEditor keeps its props.
  const style = readFileSync(resolve(process.cwd(), "src/app/admin/tab-style.tsx"), "utf8");
  assert.match(style, /commit\(\{ \.\.\.latest\.current, theme: next \}, text, \{ focusUndo: true \}\),\r?\n\s+\[commit\],/);
  // The translation count follows the document a moment later; the button's line still counts the same texts.
  const translation = readFileSync(resolve(process.cwd(), "src/app/admin/machine-translation.tsx"), "utf8");
  assert.match(translation, /const settledContent = useDeferredValue\(content\);/);
  assert.match(translation, /useMemo\(\(\) => untranslatedTexts\(settledContent\), \[settledContent\]\)/);
  const context = { readOnly: false, setContent: () => undefined, announce: () => undefined, commit: () => undefined, host: OWNER_HOST };
  const html = editorHtml(createElement(MachineTranslation, { content: DOCTOR, url: "/api/translate" }), context as never);
  assert.ok(html.includes(`Κείμενα χωρίς αγγλικά: ${untranslatedTexts(DOCTOR).length}`), "the first draw counts the document it is given");
});
