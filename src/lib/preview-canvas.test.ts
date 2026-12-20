import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DEVICE_WIDTH, previewScale } from "@/app/admin/live-preview";
import { clickEndsDrag, opensPopup } from "@/app/admin/preview/freeform-canvas";
import { PreviewApp } from "@/app/admin/preview/PreviewApp";
import { CanvasOverlay, EmptyPageCard, FrameNotice, GAP_REACH_PX, gapUnderPointer, INLINE_HINT, LINK_NOTICE, lineCentreX } from "@/app/admin/preview/preview-overlay";
import { PREVIEW_SELECT } from "@/app/admin/preview/protocol";
import { parseContent, type Content } from "@/lib/schema";
import { sectionTypeLabel } from "@/lib/section-types";
import { renderPreview } from "@/lib/test-fixtures/preview-canvas";

/**
 * The `/admin/preview` canvas (plan 34, DESIGN §3.5), server-rendered: every drawn section sits in a
 * `display: contents` slot tagged with its raw index; a section that draws nothing gets its placeholder card;
 * the selected section gets its outline target and a toolbar whose commands carry Greek names and tooltips.
 * The listeners, measuring and inline editing run only in a browser (the E2E covers them).
 */

const HERE = fileURLToPath(new URL(".", import.meta.url));
const read = (...parts: string[]) => readFileSync(join(HERE, "..", "..", ...parts), "utf8");
const DOCTOR = parseContent(JSON.parse(read("content", "examples", "doctor.content.json")));
const HOME_TYPES = DOCTOR.pages.find((p) => p.slug === "home")!.sections.map((s) => ("type" in s ? s.type : s.$ref));

function doctorWith(change: (doc: Content) => void): Content {
  const doc = structuredClone(DOCTOR);
  change(doc);
  return doc;
}

const slotsOf = (html: string) =>
  [...html.matchAll(/<div data-section-index="(\d+)" data-section-type="([a-z-]+)"( data-editor-selected="")? style="display:contents">/g)].map(
    (m) => ({ index: Number(m[1]), type: m[2], selected: m[3] !== undefined }),
  );

test("every drawn section of the doctor home is in a display:contents slot with its raw index and type", () => {
  const slots = slotsOf(renderPreview(DOCTOR, "home"));
  assert.deepEqual(
    slots.map((s) => s.type),
    HOME_TYPES,
  );
  assert.deepEqual(
    slots.map((s) => s.index),
    HOME_TYPES.map((_, i) => i),
  );
});

test("a section with its own entrance carries the data-ra-* marks on its slot, so the preview animates it like the site (RS-ANIM-03)", () => {
  const doc = doctorWith((d) => {
    const home = d.pages.find((p) => p.slug === "home")!;
    home.sections[1] = { ...home.sections[1], animation: { enter: { effect: "slide", distance: 40 } } } as never;
  });
  const html = renderPreview(doc, "home");
  assert.match(html, /<div data-section-index="1" data-section-type="[a-z-]+" data-ra-enter="slide" data-ra-scope="section" style="display:contents;--ra-enter-y:40px">/);
  assert.equal((html.match(/<div [^>]*data-ra-scope=/g) ?? []).length, 1, "only that slot");
  assert.ok(!/<[a-z]+ [^>]*data-ra-state/.test(html), "no element is drawn with a state: only the script writes it in the frame");
  assert.ok(!renderPreview(DOCTOR, "home").includes("data-ra-"), "a document without an animation draws no mark");
});

test("a hidden section is not drawn, and the ones after it keep their raw indices", () => {
  const doc = doctorWith((d) => {
    const home = d.pages.find((p) => p.slug === "home")!;
    home.sections[1] = { ...home.sections[1], hidden: true };
  });
  const slots = slotsOf(renderPreview(doc, "home"));
  assert.deepEqual(
    slots.map((s) => s.index),
    HOME_TYPES.map((_, i) => i).filter((i) => i !== 1),
  );
});

test("a section that draws nothing shows its placeholder card with the editor's hint and «Επεξεργασία στοιχείων»", () => {
  const doc = doctorWith((d) => {
    assert.ok(d.vertical === "doctor");
    d.practice.services = [];
  });
  const hint = "Προσθέστε υπηρεσίες από «Ρυθμίσεις ιστότοπου → Ιατρείο».";
  const html = renderPreview(doc, "home", { editor: { emptyHints: { services: hint } } });
  const services = html.slice(html.indexOf('data-section-type="services"'), html.indexOf('data-section-type="credentials"'));
  assert.ok(services.includes(`Η ενότητα «${sectionTypeLabel("services")}» δεν έχει ακόμη περιεχόμενο. ${hint}`));
  assert.match(services, /<button type="button" data-editor-action="edit-data" data-editor-chrome="">Επεξεργασία στοιχείων<\/button>/);
  assert.match(services, /^data-section-type="services" style="display:contents"><div data-editor-empty=""/, "the card is all it draws");
});

test("UXF3-I (C2-14): a page with no section to draw says so and offers «+ Προσθήκη ενότητας» at the first place", () => {
  const empty = doctorWith((d) => {
    d.pages.find((p) => p.slug === "home")!.sections = [];
  });
  const html = renderPreview(empty, "home");
  assert.match(html, /<div class="editor-empty-card" role="note" data-editor-chrome=""><p>Η σελίδα δεν έχει ακόμη ενότητες\.<\/p><button type="button"[^>]*>(<span aria-hidden="true">\+ <\/span>)?Προσθήκη ενότητας<\/button><\/div>/);
  const readOnly = renderPreview(empty, "home", { editor: { editable: false } });
  assert.ok(readOnly.includes("Η σελίδα δεν έχει ακόμη ενότητες.") && !readOnly.includes("Προσθήκη ενότητας"), "a read-only site gets the line, no command");
  assert.ok(!renderPreview(DOCTOR, "home").includes("Η σελίδα δεν έχει ακόμη ενότητες."), "a page with sections has no such card");

  // The button sends what the insert line above the first section sends: open the catalogue at position 0.
  const sent: Array<[number, string]> = [];
  const card = EmptyPageCard({ editable: true, onAction: (index, action) => void sent.push([index, action]) });
  const button = (card.props.children as Array<{ type: unknown; props: { onClick?: () => void } } | null>).find((child) => child?.type === "button");
  button?.props.onClick?.();
  assert.deepEqual(sent, [[0, "insert-before"]]);
  // UXF3-E2 review F6: and the page body hands the card the frame's own action sender, the insert lines' one.
  assert.match(read("src", "app", "admin", "preview", "PreviewApp.tsx"), /<EmptyPageCard editable=\{canvas\.editable\} allHidden=\{allHidden\} onAction=\{postAction\} \/>/);
});

test("UXF3-E2 review F4: a page whose every section is hidden says so, not that it has none, and keeps the button", () => {
  const hidden = doctorWith((d) => {
    const home = d.pages.find((p) => p.slug === "home")!;
    home.sections = home.sections.map((section) => ({ ...section, hidden: true }) as never);
  });
  const html = renderPreview(hidden, "home");
  assert.match(html, /<div class="editor-empty-card" role="note" data-editor-chrome=""><p>Όλες οι ενότητες της σελίδας είναι κρυφές\.<\/p><button type="button"/);
  assert.ok(!html.includes("Η σελίδα δεν έχει ακόμη ενότητες."), "the page has sections: they are hidden");
});

test("the card is in every slot but CSS shows it only where the section drew nothing; without a hint it has no button", () => {
  const html = renderPreview(DOCTOR, "home");
  assert.ok(html.includes("[data-section-index]:has(> :not([data-editor-empty])) > [data-editor-empty] { display: none; }"));
  assert.ok(
    html.includes(`Η ενότητα «${sectionTypeLabel("doctor-hero")}» δεν έχει ακόμη περιεχόμενο.</p>`),
    "the card names the section by its type's Greek label",
  );
  assert.ok(!html.includes('data-editor-action="edit-data"'), "no hint, no data command");
});

test("the selected section is marked and gets a toolbar: Greek names as label and tooltip, move buttons off at the ends", () => {
  const first = renderPreview(DOCTOR, "home", { selection: { source: PREVIEW_SELECT, index: 0, scroll: false } });
  assert.deepEqual(
    slotsOf(first).filter((s) => s.selected).map((s) => s.index),
    [0],
  );
  const toolbar = first.slice(first.indexOf('class="editor-toolbar"'));
  // RS-UI-E03-c: the kit's Tooltip names each button (no native `title` beside it), with the shortcut's key caps where there is one.
  const caps = (...keys: string[]) => `<span class="kit-keycaps" aria-hidden="true">${keys.map((key) => `<kbd class="kit-keycap">${key}</kbd>`).join("")}</span>`;
  const expected: [label: string, keys: string[]][] = [
    ["Μετακίνηση πάνω", ["Ctrl", "Shift", "↑"]],
    ["Μετακίνηση κάτω", ["Ctrl", "Shift", "↓"]],
    ["Διπλότυπο ενότητας", ["Ctrl", "D"]],
    ["Απόκρυψη", ["Ctrl", "Shift", "H"]],
    ["Διαγραφή", ["Delete"]],
    ["Ρυθμίσεις ενότητας", []],
    ["Προσθήκη κάτω…", []],
  ];
  for (const [label, keys] of expected) {
    assert.ok(toolbar.includes(`aria-label="${label}"`), label);
    assert.ok(toolbar.includes(`<span class="kit-tooltip" aria-hidden="true">${label}${keys.length > 0 ? caps(...keys) : ""}</span>`), `the tooltip of «${label}»`);
  }
  assert.ok(!/<button[^>]*title=/.test(toolbar.slice(0, toolbar.indexOf("editor-insert-line") > 0 ? toolbar.indexOf("editor-insert-line") : undefined)), "no toolbar button keeps a native title");
  assert.match(toolbar, /aria-label="Μετακίνηση πάνω" disabled=""/);
  assert.doesNotMatch(toolbar, /aria-label="Μετακίνηση κάτω" disabled=""/);
  assert.ok(!toolbar.includes("Επεξεργασία στοιχείων"), "no data command for a type without a hint");
  assert.ok(first.includes("kit-tooltip"), "the frame has the tooltip's stylesheet (the overlay renders KitStyles)");

  const last = HOME_TYPES.length - 1;
  const end = renderPreview(DOCTOR, "home", {
    selection: { source: PREVIEW_SELECT, index: last, scroll: true },
    editor: { emptyHints: { [HOME_TYPES[last]]: "Συμπληρώστε τους συνδέσμους στο «Ιστότοπος»." } },
  });
  const endToolbar = end.slice(end.indexOf('class="editor-toolbar"'));
  assert.match(endToolbar, /aria-label="Μετακίνηση κάτω" disabled=""/);
  assert.ok(endToolbar.includes('aria-label="Επεξεργασία στοιχείων"'));
});

test("RS-UI-E03-c: a locked action's tooltip says why, and the button keeps its own name", () => {
  const html = renderToStaticMarkup(
    createElement(CanvasOverlay, {
      selected: { index: 0, label: "Υποσέλιδο", first: false, last: true, hasData: false, editable: true, lockReason: "Η τελευταία ενότητα δεν διαγράφεται." },
      field: undefined,
      onAction: () => undefined,
    }),
  ).replace(/<style[^>]*>[^]*?<\/style>/g, "");
  assert.ok(html.includes('aria-label="Διαγραφή" disabled=""'), "the locked button is off, named «Διαγραφή»");
  assert.ok(html.includes('<span class="kit-tooltip" aria-hidden="true">Η τελευταία ενότητα δεν διαγράφεται.<span class="kit-keycaps"'), "its tooltip says the reason, with the keys");
});

test("a read-only site's toolbar names the section and offers no command", () => {
  const html = renderPreview(DOCTOR, "home", { selection: { source: PREVIEW_SELECT, index: 0, scroll: false }, editor: { editable: false } });
  const toolbar = html.slice(html.indexOf('class="editor-toolbar"'), html.indexOf('class="editor-hint"'));
  assert.ok(toolbar.includes('aria-label="Ενέργειες ενότητας: '));
  assert.doesNotMatch(toolbar, /<button/);
});

test("a read-only site's empty-section card says where the content goes, without «Επεξεργασία στοιχείων»", () => {
  const doc = doctorWith((d) => {
    assert.ok(d.vertical === "doctor");
    d.practice.services = [];
  });
  const hint = "Προσθέστε υπηρεσίες από «Ρυθμίσεις ιστότοπου → Ιατρείο».";
  const html = renderPreview(doc, "home", { editor: { editable: false, emptyHints: { services: hint } } });
  const services = html.slice(html.indexOf('data-section-type="services"'), html.indexOf('data-section-type="credentials"'));
  assert.ok(services.includes(hint));
  assert.ok(!html.includes('data-editor-action="edit-data"'), "a button that could do nothing is not offered");
});

test("toolbar sizes compensate the editor's scale: 28 px on screen, 44 px under a coarse pointer", () => {
  const html = renderPreview(DOCTOR, "home");
  assert.ok(html.includes("width: calc(28px / var(--k, 1)); height: calc(28px / var(--k, 1));"));
  // RS-UI-E17-c: even sizes, 4 px apart, and the name label as high as a button.
  assert.match(html, /\.editor-toolbar \{[^}]*gap: calc\(4px \/ var\(--k, 1\)\); padding: calc\(4px \/ var\(--k, 1\)\);/);
  assert.match(html, /\.editor-toolbar-label \{[^}]*line-height: calc\(28px \/ var\(--k, 1\)\);/);
  assert.match(html, /@media \(pointer: coarse\) \{\s*\.editor-toolbar button \{ width: calc\(44px \/ var\(--k, 1\)\); height: calc\(44px \/ var\(--k, 1\)\); \}/);
  assert.ok(html.includes(INLINE_HINT), "the inline-editing hint is ready for the selected section");
  // The hint sits right under the toolbar: the toolbar, with its buttons' tooltips, lies above it.
  const layerOf = (name: string) => Number(html.match(new RegExp(`[.]${name} [{] position: absolute; z-index: ([0-9]+);`))?.[1]);
  assert.ok(layerOf("editor-toolbar") > layerOf("editor-hint"));
});

test("the empty-section card compensates the scale too: its text, and a button of 32 px on screen, 44 px under a coarse pointer", () => {
  // At 1024 px the frame is drawn at k ≈ 0.475: a card in plain rem units showed 7 px text and a 17 px button.
  const html = renderPreview(DOCTOR, "home");
  const card = /\.editor-empty-card \{([^}]*)\}/.exec(html)?.[1] ?? "";
  assert.ok(card.includes("font-size: calc(15px / var(--k, 1));"), card);
  assert.ok(card.includes("padding: calc(24px / var(--k, 1));"), card);
  assert.doesNotMatch(card, /\d(rem|em)\b/, "no size of the card is left in the frame's own units");
  const button = /\.editor-empty-card button \{([^}]*)\}/.exec(html)?.[1] ?? "";
  assert.ok(button.includes("min-height: calc(32px / var(--k, 1));"), button);
  assert.match(html, /@media \(pointer: coarse\) \{[^@]*\.editor-empty-card button \{ min-height: calc\(44px \/ var\(--k, 1\)\); \}/);
});

test("the link notice is a live region that stays in the page and speaks only while shown", () => {
  assert.equal(renderToStaticMarkup(createElement(FrameNotice, { text: null })), '<p role="status" class="editor-notice" data-editor-chrome=""></p>');
  assert.ok(renderToStaticMarkup(createElement(FrameNotice, { text: LINK_NOTICE })).includes(LINK_NOTICE));
});

test("before any message the frame is the static shell: one <h1>, nothing else to audit", () => {
  const html = renderToStaticMarkup(createElement(PreviewApp));
  assert.equal((html.match(/<h1/g) ?? []).length, 1);
  assert.ok(html.includes(">Προεπισκόπηση</h1>"));
});

test("the frame is rendered at the device's real width and scaled down, never up", () => {
  assert.deepEqual(DEVICE_WIDTH, { desktop: 1280, tablet: 768, phone: 390 });
  assert.equal(previewScale(0, 1280), 1, "unmeasured pane");
  assert.equal(previewScale(640, 1280), 0.5);
  assert.equal(previewScale(2000, 1280), 1);
  assert.equal(previewScale(390, 390), 1);
});

test("the section specs stay out of the preview bundle: the frame gets their lists over postMessage", () => {
  for (const file of ["PreviewApp.tsx", "preview-overlay.tsx"]) {
    const source = read("src", "app", "admin", "preview", file);
    assert.doesNotMatch(source, /from "@\/lib\/field-spec|from "@\/app\/admin\/(section-editors|spec-editor)/, file);
  }
});

test("the section toolbar never widens a phone preview: it is capped at the frame and only its label shrinks", () => {
  // Live test 2026-10-04: at 390 px the toolbar reached 412–459 px and the frame scrolled sideways.
  const overlay = read("src", "app", "admin", "preview", "preview-overlay.tsx");
  assert.match(overlay, /\.editor-toolbar \{[^}]*max-width: calc\(100vw - 24px \/ var\(--k, 1\)\);/);
  assert.match(overlay, /\.editor-toolbar-label \{ min-width: 0; flex: 0 1 auto;/);
  assert.match(overlay, /\.editor-toolbar button \{ position: relative; flex: none;/);
});

test("a toolbar tooltip hangs from the toolbar's start edge, wraps, and is never wider than the toolbar (AUD-01-e-001, AUD-01-z1-001)", () => {
  const overlay = read("src", "app", "admin", "preview", "preview-overlay.tsx");
  assert.match(overlay, /\.editor-toolbar \.kit-tip-anchor \{ position: static; \}/);
  assert.match(overlay, /\.editor-toolbar \.kit-tooltip \{ inset-inline-start: 0; white-space: normal; max-width: min\(calc\(260px \/ var\(--k, 1\)\), 100%\); \}/);
  assert.doesNotMatch(overlay, /nth-last-child\(-n\+3\) \.kit-tooltip/, "no rule that assumes the last buttons sit at the frame's edge");
});

test("inside a section a carousel's own controls keep working in the preview (and select the section); slides do not", () => {
  // Live test 2026-10-04: arrows and thumbnails did nothing in the editor. Checked headless: arrow 1/8 → 2/8, a
  // stage thumbnail → 4/8, the gallery row selected.
  // The click handler moved from PreviewApp.tsx to canvas-clicks.ts.
  const app = read("src", "app", "admin", "preview", "canvas-clicks.ts").replace(/\r\n/g, "\n");
  assert.match(app, /import \{ isCarouselControl, pickedItemIndex \} from "@\/lib\/preview-items";/);
  const click = app.slice(app.indexOf("function onClick(e: MouseEvent)"));
  const passThrough = click.indexOf("if (isCarouselControl(slot, target)) {");
  const block = click.indexOf("// Inside a section every other click is the editor's");
  assert.ok(passThrough > 0 && passThrough < block, "the carousel check runs before the section's click is blocked");
});

test("a selected «Ελεύθερη σύνθεση» gets the canvas toolbar; the section's own markup stays the site's (plan 42)", () => {
  const doc = doctorWith((d) => {
    d.pages.find((p) => p.slug === "home")!.sections.push({
      type: "freeform",
      props: { elements: [{ id: "a", type: "text", props: { text: "Γεια" }, layout: { desktop: { x: 1, y: 0, w: 4, h: 1, order: null, hidden: false } } }, { id: "b", type: "image", props: {} }] },
    } as never);
  });
  const index = doc.pages.find((p) => p.slug === "home")!.sections.length - 1;
  const select = (at: number) => ({ source: PREVIEW_SELECT, index: at, scroll: false }) as const;
  const html = renderPreview(doc, "home", { selection: select(index) });
  assert.ok(html.includes('class="canvas-toolbar" role="toolbar"'), "the toolbar is drawn");
  // Icon buttons: each name is the button's accessible name and starts its tooltip.
  for (const label of ["Πλέγμα", "Οδηγοί", "Ελεύθερο", "Μπροστά", "Πίσω"]) assert.ok(html.includes(`aria-label="${label}" title="${label}: `), label);
  assert.ok(html.includes('aria-label="Διάταξη" title="Διάταξη" aria-expanded="true"'), "the toolbar folds away with its first button");
  assert.ok(html.includes('aria-pressed="true"'), "one snapping mode is chosen («Πλέγμα» by default)");
  assert.ok(html.includes(">1. Κείμενο</option>") && html.includes(">2. Εικόνα</option>"), "the element list names each element");
  assert.ok(!/<[a-z]+ [^>]*data-editor-canvas/.test(html), "the section is marked only in the browser, never in the drawn markup");
  assert.ok(/<div data-el="freeform[\w-]+-a" class="freeform-el">/.test(html), "each element cell is the site's own (its data-el carries the section's prefix)");

  assert.ok(!renderPreview(doc, "home", { selection: select(0) }).includes("canvas-toolbar"), "another section: no canvas");
  assert.ok(!renderPreview(doc, "home", { selection: select(index), editor: { editable: false } }).includes("canvas-toolbar"), "read-only: no canvas");
});
test("on the canvas a plain press on a pop-up button still opens the pop-up (plan 41); Alt selects it (plan 42)", () => {
  class FakeDialog {}
  const globals = globalThis as Record<string, unknown>;
  const saved = { document: globals.document, HTMLDialogElement: globals.HTMLDialogElement };
  globals.HTMLDialogElement = FakeDialog;
  globals.document = { getElementById: (id: string) => (id === "modal-signup" ? new FakeDialog() : null) };
  const pressedIn = (href: string | null) =>
    ({ closest: () => (href === null ? null : { getAttribute: () => href }) }) as unknown as Element;
  try {
    assert.equal(opensPopup(pressedIn("#modal-signup"), false), true, "the canvas leaves it to the click");
    assert.equal(opensPopup(pressedIn("#modal-signup"), true), false, "Alt: the canvas selects it");
    assert.equal(opensPopup(pressedIn("/contact"), false), false, "an ordinary button is selected and dragged");
    assert.equal(opensPopup(pressedIn("#modal-gone"), false), false, "a pop-up that is not on the page");
    assert.equal(opensPopup(pressedIn(null), false), false, "not a link at all");
  } finally {
    globals.document = saved.document;
    globals.HTMLDialogElement = saved.HTMLDialogElement;
  }
  // The frame's click opens the pop-up before the canvas keeps the click for itself.
  const preview = read("src", "app", "admin", "preview", "canvas-clicks.ts");
  assert.ok(preview.indexOf("openPopup(popup, anchor as HTMLElement)") < preview.indexOf("if (target.closest(`[${CANVAS_ATTRIBUTE}]`)) return;"));
});

test("a pop-up button is dragged by the button itself; the click that ends the drag opens nothing (live test plan 42)", () => {
  assert.equal(clickEndsDrag(), false, "no drag yet: a click opens the pop-up");
  const canvas = read("src", "app", "admin", "preview", "freeform-canvas.tsx").replace(/\r\n/g, "\n");
  // The press on a pop-up button starts a gesture too; it is selected and captured only once it travels.
  assert.match(canvas, /const popup = opensPopup\(pressed, event\.altKey\);\n\s*if \(!popup\) \{/);
  assert.match(canvas, /begin\(event, grid, element, "move", popup\);/);
  // A drag back to the cell it started from is taken back, not closed as an undo step.
  assert.match(canvas, /if \(current\.sent && sameCell\(current\.last, current\.start\)\) \{\n\s*cancel\(current\);/);
  const preview = read("src", "app", "admin", "preview", "canvas-clicks.ts");
  assert.match(preview, /const endsDrag = clickEndsDrag\(\);\s*if \(popup && !endsDrag\) \{/);
});

test("Esc reaches the site's own pop-ups and phone menus; a new phone-menu style closes an open one (live test plan 42)", () => {
  const preview = read("src", "app", "admin", "preview", "PreviewApp.tsx").replace(/\r\n/g, "\n");
  // The key handler moved to canvas-clicks.ts; the frame hands it its own pop-up check.
  const clicks = read("src", "app", "admin", "preview", "canvas-clicks.ts").replace(/\r\n/g, "\n");
  assert.match(preview, /focused\.closest\('\[role="dialog"\]'\)/, "a Radix side panel or sheet holding the focus");
  assert.match(preview, /createKeyHandler\(\{[^}]*sitePopupOpen/, "the frame hands its own pop-up check to the key handler");
  assert.match(clicks, /const popupOpen = context\.sitePopupOpen\(\);\s*if \(e\.key === "Escape" && popupOpen\) return;/);
  assert.match(preview, /key=\{shellReaders\.getSite\(\)\.header\.mobileMenu \?\? DEFAULT_MOBILE_MENU\}/);
});

test("in the editor an empty «Ελεύθερη σύνθεση» element gets a visible box; the site's markup has none", () => {
  const overlay = read("src", "app", "admin", "preview", "preview-overlay.tsx");
  assert.match(overlay, /\.freeform-section > \[data-el\]:not\(:has\(> :not\(p:empty\)\)\) \{ min-height: calc\(48px \/ var\(--k, 1\)\);/);
  const site = read("src", "components", "sections", "freeform.tsx");
  assert.doesNotMatch(site, /:empty|min-height/, "the published section is unchanged");
});

test("the canvas toolbar is one row of icons on a phone; its handles sit outside the element's box", () => {
  const canvas = read("src", "app", "admin", "preview", "freeform-canvas.tsx");
  assert.match(canvas, /\.canvas-toolbar \{[^}]*flex-wrap: nowrap;/);
  assert.match(canvas, /\.canvas-frame \{[^}]*outline: calc\(2px/);
  assert.match(canvas, /\.canvas-handle\[data-canvas-handle="nw"\] \{[^}]*transform: translate\(-100%, -100%\);/);
});

test("the toolbar's «Μετακίνηση πάνω/κάτω» count only the sections the frame draws (EDITOR2-10)", () => {
  const home = DOCTOR.pages.find((p) => p.slug === "home")!;
  const last = home.sections.length - 1;
  const hiddenFirst = doctorWith((d) => {
    const sections = d.pages.find((p) => p.slug === "home")!.sections;
    sections[0] = { ...sections[0], hidden: true };
  });
  const select = (at: number) => ({ source: PREVIEW_SELECT, index: at, scroll: false }) as const;
  const button = (html: string, label: string) => html.match(new RegExp(`<button[^>]*aria-label="${label}"[^>]*>`))![0];
  const firstDrawn = renderPreview(hiddenFirst, "home", { selection: select(1) });
  assert.match(button(firstDrawn, "Μετακίνηση πάνω"), / disabled=""/, "the first drawn section has nothing above it to pass");
  assert.doesNotMatch(button(firstDrawn, "Μετακίνηση κάτω"), / disabled=""/);
  const hiddenLast = doctorWith((d) => {
    const sections = d.pages.find((p) => p.slug === "home")!.sections;
    sections[last] = { ...sections[last], hidden: true };
  });
  const lastDrawn = renderPreview(hiddenLast, "home", { selection: select(last - 1) });
  assert.match(button(lastDrawn, "Μετακίνηση κάτω"), / disabled=""/, "the last drawn section has nothing below it to pass");
});

test("under 900 px the canvas toolbar and the frame notice sit at the top, clear of the inspector's bottom sheet (EDITOR2-03)", () => {
  const canvas = read("src", "app", "admin", "preview", "freeform-canvas.tsx");
  const overlay = read("src", "app", "admin", "preview", "preview-overlay.tsx");
  assert.match(canvas, /:root\[data-editor-controls-top\] \.canvas-toolbar \{ top: calc\(12px \/ var\(--k, 1\)\); bottom: auto; \}/);
  assert.match(overlay, /:root\[data-editor-controls-top\] \.editor-notice \{ top: calc\(16px \/ var\(--k, 1\)\); bottom: auto; \}/);
  // The section's own toolbar (same layer) goes below the canvas toolbar when a section at the top of the frame would put it under.
  assert.match(overlay, /querySelector\("\.canvas-toolbar"\)/);
  assert.match(overlay, /top = window\.scrollY \+ bar\.bottom \+ gap;/);
  // The mark is the parent's word (it knows the sheet is up), set on the frame's root from the editor state.
  const app = read("src", "app", "admin", "preview", "PreviewApp.tsx");
  assert.match(app, /root\.toggleAttribute\("data-editor-controls-top", editorState\?\.controlsAtTop === true\);/);
  const live = read("src", "app", "admin", "live-preview.tsx");
  assert.match(live, /controlsAtTop: narrow/);
  assert.match(live, /useMediaQuery\(NARROW_QUERY\)/);
});

test("RS-UI-E17-a: a line's edge is the one the pointer is near, and its centre moves left when it would cover the toolbar", () => {
  const box = { top: 100, left: 0, width: 800, height: 400 };
  assert.equal(gapUnderPointer(115, box, GAP_REACH_PX), "above");
  assert.equal(gapUnderPointer(480, box, GAP_REACH_PX), "below");
  assert.equal(gapUnderPointer(300, box, GAP_REACH_PX), null);
  assert.equal(gapUnderPointer(null, box, GAP_REACH_PX), null);
  const line = { width: 120, height: 28 };
  assert.equal(lineCentreX(line, 100, box, null), 400);
  assert.equal(lineCentreX(line, 500, box, { top: 60, left: 380, width: 420, height: 36 }), 400, "the toolbar is far from this line");
  assert.equal(lineCentreX(line, 100, box, { top: 104, left: 380, width: 420, height: 36 }), 68, "box.left + half the line + 8");
});
