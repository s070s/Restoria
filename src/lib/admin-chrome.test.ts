import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  ConfirmDialog,
  Dialog,
  PromptDialog,
  promptEmptyError,
  promptOutcome,
  TYPE_TO_CONFIRM_MISMATCH,
  TypeToConfirmDialog,
  typeToConfirmMatches,
} from "@/app/admin/dialogs";
import { shortcutKeys } from "@/lib/editor-shortcuts";
import { MENU_STYLES, MenuButton, menuNeedsEscape, menuPlacement, menuShift, type MenuDef } from "@/app/admin/menubar";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import { flattenMenus } from "@/app/admin/shell/editor-menus";
import {
  edgeScrollDelta,
  edgeScroller,
  EDGE_SCROLL_STEP_PX,
  REORDER_ROW,
  reorderEnd,
  reorderLine,
  reorderMove,
  reorderStart,
  usePointerReorder,
  visibleBand,
} from "@/app/admin/pointer-reorder";
import { editorShellSource } from "./test-fixtures/editor-shell-source";

/**
 * The editor's chrome primitives (plan 34, DESIGN §4.2–§4.4, package A6): the APG menu button («Περισσότερα»),
 * the native `<dialog>`s, and pointer reordering. Their keyboard and drag arithmetic are `menu-nav.ts` and
 * `outline-dnd.ts` (tested on their own); here the server-rendered markup is checked for the roles and ARIA
 * states assistive technology reads, the dialogs for their labelling and initial-focus target, and the pure
 * pieces for what they decide.
 */

const noop = () => {};

interface Tag {
  name: string;
  attrs: Record<string, string>;
  /** The text up to the element's closing tag (no nesting of the same tag name inside). */
  inner: string;
}

/** Every opening tag of `markup`, with its attributes and its inner markup. */
function tags(markup: string): Tag[] {
  return [...markup.matchAll(/<([a-z0-9]+)((?:\s+[a-zA-Z-]+(?:="[^"]*")?)*)\s*\/?>/g)].map((m) => {
    const attrs: Record<string, string> = {};
    for (const a of m[2].matchAll(/([a-zA-Z-]+)(?:="([^"]*)")?/g)) attrs[a[1]] = a[2] ?? "";
    const start = (m.index ?? 0) + m[0].length;
    const end = markup.indexOf(`</${m[1]}>`, start);
    return { name: m[1], attrs, inner: end < 0 ? "" : markup.slice(start, end) };
  });
}

/** The text a screen reader reads for an element: its inner markup without `aria-hidden` spans (the key caps too) and tags. */
function spokenText(inner: string): string {
  return inner
    .replace(/<span class="kit-keycaps[^"]*" aria-hidden="true">.*?<\/kbd><\/span>/g, "")
    .replace(/<span[^>]*aria-hidden="true"[^>]*>[^<]*<\/span>/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .trim();
}

function byRole(all: Tag[], role: string): Tag[] {
  return all.filter((t) => t.attrs.role === role);
}

function render(element: ReactElement): Tag[] {
  return tags(renderToStaticMarkup(element));
}

const EDITOR_MENUS: MenuDef[] = [
  {
    label: "Αρχείο",
    items: [
      { label: "Νέος ιστότοπος…", onSelect: noop },
      { label: "Αποθήκευση", onSelect: noop, shortcut: { text: "Ctrl+S", aria: "Control+S" } },
      { label: "Κλείσιμο", onSelect: noop, separatorBefore: true },
    ],
  },
  {
    label: "Επεξεργασία",
    items: [
      { label: "Αναίρεση", onSelect: noop, shortcut: { text: "Ctrl+Z", aria: "Control+Z" } },
      { label: "Επανάληψη", onSelect: noop, shortcut: { text: "Ctrl+Shift+Z, Ctrl+Y", aria: "Control+Shift+Z Control+Y" } },
      { label: "Μετακίνηση πάνω", onSelect: noop, disabled: true, shortcut: { text: "Ctrl+Shift+↑", aria: "Control+Shift+ArrowUp" } },
      { label: "Διαγραφή ενότητας", onSelect: noop, disabled: true, shortcut: { text: "Delete", aria: "Delete" } },
    ],
  },
  {
    label: "Προβολή",
    items: [
      { label: "Υπολογιστής", onSelect: noop, kind: "radio", checked: true },
      { label: "Tablet", onSelect: noop, kind: "radio", checked: false },
      { label: "Κινητό", onSelect: noop, kind: "radio" },
      { label: "Περιγράμματα ενοτήτων", onSelect: noop, kind: "checkbox", checked: true, separatorBefore: true },
      { label: "Πλαϊνή στήλη", onSelect: noop, kind: "checkbox" },
    ],
  },
  {
    label: "Βοήθεια",
    items: [{ label: "Συντομεύσεις πληκτρολογίου", onSelect: noop, shortcut: { text: "⌘/", aria: "Meta+/" } }],
  },
];

/** ARIA key names (`Control+Shift+ArrowUp`), space-separated alternatives — never «Ctrl» or an arrow glyph. */
const ARIA_KEYS = /^(?:(?:Control|Meta|Shift|Alt)\+)*(?:Delete|Escape|Enter|Arrow(?:Up|Down|Left|Right)|[A-Z0-9/])(?: (?:(?:Control|Meta|Shift|Alt)\+)*(?:Delete|Escape|Enter|Arrow(?:Up|Down|Left|Right)|[A-Z0-9/]))*$/;

/** «Περισσότερα» as the task bar draws it: every menu's items in one menu button, the menus apart by separators. */
function moreMenu(menus: readonly MenuDef[]) {
  return createElement(MenuButton, { label: "Περισσότερα", items: flattenMenus(menus) }, "⋯");
}

test("RS-UI-E03-d: a MenuButton with tooltip draws its icon-only trigger in the kit Tooltip, with no title; without it the markup is as before", () => {
  const items = [{ label: "Α", onSelect: () => undefined }];
  const draw = (extra: { tooltip?: boolean }) => renderToStaticMarkup(createElement(MenuButton, { label: "Περισσότερα", items, ...extra }, "⋯")).replace(/<style[^>]*>[^]*?<\/style>/g, "");
  const withTip = draw({ tooltip: true });
  assert.ok(withTip.includes('<span class="kit-tip-anchor"><button type="button" id='), "the trigger sits in the tooltip's anchor");
  assert.ok(withTip.includes('<span class="kit-tooltip" aria-hidden="true">Περισσότερα</span>'), "the tooltip says its label");
  assert.doesNotMatch(withTip, /<button[^>]*title=/, "no native title beside it");
  assert.match(withTip, /<button type="button" id="[^"]+" class="admin-menu-trigger" aria-label="Περισσότερα" aria-haspopup="menu"/);
  const plain = draw({});
  assert.ok(!plain.includes("kit-tip-anchor") && plain.includes('title="Περισσότερα"'), "the title stays without the option");
});

test("RS-UI-E03-d: the four «⋯» triggers ask for the tooltip", () => {
  for (const [file, count] of [
    ["src/app/admin/shell/more-menu.tsx", 1],
    ["src/app/(control-plane)/restoria/components/sites-dashboard.tsx", 1],
    ["src/app/(control-plane)/restoria/components/site-row.tsx", 1],
    ["src/app/(control-plane)/restoria/components/client-cleanup.tsx", 1],
  ] as const) {
    const partsFile = file.endsWith("sites-dashboard.tsx") ? file.replace(".tsx", "-parts.tsx") : null;
    const source = (readFileSync(resolve(file), "utf8") + (partsFile ? readFileSync(resolve(partsFile), "utf8") : "")).replace(/\r\n/g, "\n");
    assert.equal(source.split(/\n\s+tooltip\n|\btooltip>/).length - 1, count, file);
  }
});

test("RS-UI-E10-a: every chosen menu item shows the same ✓; a keyboard ring of 3 px; a danger item that is active has the danger background", () => {
  const onSelect = () => undefined;
  const html = renderToStaticMarkup(
    createElement(
      MenuButton,
      {
        label: "Μενού",
        items: [
          { label: "Α", kind: "radio", checked: true, group: "Ομάδα", onSelect },
          { label: "Β", kind: "checkbox", checked: true, onSelect },
        ],
      },
      "Μενού",
    ),
  );
  assert.equal(html.split('<span class="admin-menu-check" aria-hidden="true">✓</span>').length - 1, 2, "a radio and a checkbox show the same mark");
  assert.ok(!html.includes("●"));
  assert.ok(!readFileSync(resolve("src/app/admin/menubar.tsx"), "utf8").includes("●"), "no dot mark in the menu code");
  assert.ok(MENU_STYLES.includes(`.admin-menu-item:focus-visible { outline: 3px solid ${P.focus}; outline-offset: -3px; }`));
  assert.doesNotMatch(MENU_STYLES, /\.admin-menu-item:focus \{/);
  assert.ok(MENU_STYLES.includes(`.admin-menu-item[data-danger="true"][data-active="true"]:not([aria-disabled="true"]) { background: ${P.dangerBg}; }`));
});

test("menu items carry their kind, checked state, disabled state and shortcuts in ARIA key names", () => {
  const all = render(moreMenu(EDITOR_MENUS));
  const items = all.filter((t) => /^menuitem(radio|checkbox)?$/.test(t.attrs.role ?? ""));
  const expected = EDITOR_MENUS.flatMap((m) => m.items);
  assert.deepEqual(
    items.map((t) => spokenText(t.inner)),
    expected.map((i) => i.label),
    "the accessible name is the label alone (the shortcut text and check mark are aria-hidden)",
  );
  items.forEach((item, i) => {
    const def = expected[i];
    const role = def.kind === "radio" ? "menuitemradio" : def.kind === "checkbox" ? "menuitemcheckbox" : "menuitem";
    assert.equal(item.attrs.role, role, def.label);
    assert.equal(item.attrs.tabindex, "-1", `${def.label} is focusable by script, not in the tab order`);
    if (def.kind) assert.equal(item.attrs["aria-checked"], def.checked ? "true" : "false", `${def.label} states aria-checked`);
    else assert.equal(item.attrs["aria-checked"], undefined, `${def.label} is not checkable`);
    if (def.disabled) {
      assert.equal(item.attrs["aria-disabled"], "true", `${def.label} is aria-disabled`);
      assert.equal(item.attrs.disabled, undefined, `${def.label} stays focusable (no disabled attribute)`);
    } else assert.equal(item.attrs["aria-disabled"], undefined);
    if (def.shortcut) {
      assert.equal(item.attrs["aria-keyshortcuts"], def.shortcut.aria);
      assert.match(item.attrs["aria-keyshortcuts"], ARIA_KEYS, `${def.label}: ARIA key names`);
      assert.ok(item.inner.includes('<span class="kit-keycaps kit-keycaps-menu" aria-hidden="true">'), `${def.label} shows its shortcut as key caps`);
      for (const key of shortcutKeys(def.shortcut.text).flat()) assert.ok(item.inner.includes(`<kbd class="kit-keycap">${key}</kbd>`), `${def.label}: the key «${key}»`);
      assert.ok(!item.inner.includes("admin-menu-shortcut"), "the old plain-text shortcut is gone");
    } else assert.equal(item.attrs["aria-keyshortcuts"], undefined);
  });
  // A separator before «Κλείσιμο» and before the checkbox group; each menu starts with its heading instead of a separator.
  assert.equal(byRole(all, "separator").length, 2);
  assert.equal(all.filter((t) => (t.attrs.class ?? "").includes("admin-menu-heading")).length, EDITOR_MENUS.length);
});

test("a menu's radio sets are named groups (APG), so each is announced as a set of its own", () => {
  const view: MenuDef = {
    label: "Προβολή",
    items: [
      { label: "Υπολογιστής", onSelect: noop, kind: "radio", checked: true, group: "Συσκευή προεπισκόπησης" },
      { label: "Tablet", onSelect: noop, kind: "radio", group: "Συσκευή προεπισκόπησης" },
      { label: "Κινητό", onSelect: noop, kind: "radio", group: "Συσκευή προεπισκόπησης" },
      { label: "Περιγράμματα ενοτήτων", onSelect: noop, kind: "checkbox", separatorBefore: true },
      { label: "ΕΛ", onSelect: noop, kind: "radio", checked: true, group: "Γλώσσα", separatorBefore: true },
      { label: "EN", onSelect: noop, kind: "radio", group: "Γλώσσα" },
    ],
  };
  const markup = renderToStaticMarkup(moreMenu([view]));
  const groups = [...markup.matchAll(/<li role="none"><ul role="group" aria-label="([^"]+)" class="admin-menu-group">(.*?)<\/ul><\/li>/g)];
  assert.deepEqual(
    groups.map((g) => [g[1], [...g[2].matchAll(/role="menuitemradio"/g)].length]),
    [["Συσκευή προεπισκόπησης", 3], ["Γλώσσα", 2]],
  );
  assert.ok(!groups.some((g) => g[2].includes("menuitemcheckbox")), "the checkbox between them is in no set");
  // The flat item index the keyboard (menu-nav) and focus use is unchanged by the grouping.
  assert.deepEqual([...markup.matchAll(/data-menu-item="(\d)"/g)].map((m) => m[1]).join(), "0,1,2,3,4,5");
  assert.equal(byRole(render(moreMenu([view])), "separator").length, 2);
});

/** A row handle as the outline draws it: a menu button that is also the drag handle. */
function OutlineHandle() {
  const reorder = usePointerReorder({ listRef: { current: null }, onMove: noop });
  return createElement(
    "ol",
    null,
    createElement(
      "li",
      { [REORDER_ROW]: "" },
      createElement(
        MenuButton,
        {
          label: "Ενέργειες ενότητας 1: Υπηρεσίες",
          items: [
            { label: "Μετακίνηση πάνω", onSelect: noop, disabled: true },
            { label: "Μετακίνηση κάτω", onSelect: noop },
            { label: "Διαγραφή ενότητας", onSelect: noop },
          ],
          triggerProps: { ...reorder.handleProps(0), "data-section-key": "s1" },
        },
        "⋮⋮",
      ),
    ),
  );
}

test("a menu button is a labelled button with aria-haspopup, aria-expanded and aria-controls; its menu is named by it", () => {
  const all = render(createElement(OutlineHandle));
  const button = all.find((t) => t.name === "button");
  assert.ok(button);
  assert.equal(button.attrs.type, "button");
  assert.equal(button.attrs["aria-label"], "Ενέργειες ενότητας 1: Υπηρεσίες");
  assert.equal(button.attrs["aria-haspopup"], "menu");
  assert.equal(button.attrs["aria-expanded"], "false");
  assert.equal(button.attrs["data-section-key"], "s1", "the caller's data attributes reach the button");
  assert.equal(button.attrs.role, undefined, "a menu button keeps the button role");
  assert.match(button.attrs.style ?? "", /touch-action:none/, "the drag handle keeps a finger from scrolling the page");
  const [menu] = byRole(all, "menu");
  assert.equal(button.attrs["aria-controls"], menu.attrs.id);
  assert.equal(menu.attrs["aria-labelledby"], button.attrs.id);
  assert.ok("hidden" in menu.attrs);
  const items = byRole(all, "menuitem");
  assert.deepEqual(
    items.map((t) => [spokenText(t.inner), t.attrs["aria-disabled"]]),
    [
      ["Μετακίνηση πάνω", "true"],
      ["Μετακίνηση κάτω", undefined],
      ["Διαγραφή ενότητας", undefined],
    ],
  );
  assert.equal(byRole(all, "menubar").length, 0);
});

test("a menu button whose items are a function builds no menu until it is opened: the closed menu is an empty, hidden list", () => {
  // Review round 3 of wave C: the outline built the whole ⋮⋮ menu of every row on every render — each keystroke in
  // a section's field — and each menu ran its own hide check over the page's sections.
  let built = 0;
  const all = render(
    createElement(
      MenuButton,
      {
        label: "Ενέργειες ενότητας 2: Βιογραφικό",
        items: () => {
          built += 1;
          return [{ label: "Διαγραφή ενότητας", onSelect: noop }];
        },
      },
      "⋮⋮",
    ),
  );
  assert.equal(built, 0, "a render of the closed button asks for nothing");
  const button = all.find((t) => t.name === "button");
  const [menu] = byRole(all, "menu");
  assert.ok(button && menu);
  assert.equal(button.attrs["aria-expanded"], "false");
  assert.equal(button.attrs["aria-controls"], menu.attrs.id, "the button still names its (hidden, empty) menu");
  assert.ok("hidden" in menu.attrs);
  assert.equal(byRole(all, "menuitem").length, 0);
  // The items are asked for when the menu opens and on each render while it is open, and the keys get a model of them.
  const source = readFileSync(resolve(process.cwd(), "src/app/admin/menubar.tsx"), "utf8");
  assert.match(source, /const shown = \(lazy \? \(open \? items\(\) : NO_ITEMS\) : items\)\.map\(shownCommand\);/);
  assert.match(source, /const opened = openMenu\(model\(\), 0, "first"\);/);
  // A row (memoised since audit 37, A-8) asks the outline for its menu when it opens, from the latest page.
  const outline = readFileSync(resolve(process.cwd(), "src/app/admin/outline.tsx"), "utf8");
  assert.match(outline, /items=\{\(\) => itemsFor\(index\)\}/, "the outline's rows hand their menus over as functions");
  assert.match(outline, /return rowMenuItems\(\{ page: now\.page, index, mac,/);
});

test("an open menu is shifted left just enough to stay inside the viewport", () => {
  assert.equal(menuShift({ left: 10, right: 300 }, 390), 0, "fits");
  assert.equal(menuShift({ left: 200, right: 450 }, 390), -68, "right edge back to 382");
  assert.equal(menuShift({ left: 40, right: 500 }, 390), -32, "never past the left margin");
  assert.equal(menuShift({ left: 4, right: 500 }, 390), 0, "already at the left margin");
});

test("menuPlacement: a menu opens upward only when it overflows below and there is more room above; too tall ⇒ it scrolls", () => {
  const vh = 800;
  // Fits below: stays below, no cap.
  assert.deepEqual(menuPlacement({ bottom: 400, height: 300 }, { top: 60, bottom: 96 }, vh), { up: false, maxHeight: null });
  // An outline row's ⋮⋮ near the bottom: below overflows, more room above ⇒ up.
  assert.deepEqual(menuPlacement({ bottom: 1044, height: 300 }, { top: 700, bottom: 740 }, vh), { up: true, maxHeight: null });
  // Overflows below, but more room below than above: stays below, capped to the room below (800-8-96-4).
  assert.deepEqual(menuPlacement({ bottom: 1100, height: 1000 }, { top: 60, bottom: 96 }, vh), { up: false, maxHeight: 692 });
  // Up, and taller than the room above (700-8-4): capped there.
  assert.deepEqual(menuPlacement({ bottom: 1444, height: 700 }, { top: 700, bottom: 740 }, vh), { up: true, maxHeight: 688 });
});

test("an outline row's menu is placed inside the sidebar that clips it, not just inside the viewport", () => {
  // The sidebar scrolls from y 56 to 600 (x 0-320) in an 800 × 1280 viewport.
  const sidebar = { top: 56, bottom: 600, left: 0, right: 320 };
  const menu = { bottom: 740, height: 300 };
  const trigger = { top: 400, bottom: 436 };
  assert.deepEqual(menuPlacement(menu, trigger, 800), { up: false, maxHeight: null }, "the viewport alone has room below");
  // In the sidebar: 600-8-436-4 = 152 below, 400-64-4 = 332 above ⇒ up, and it fits.
  assert.deepEqual(menuPlacement(menu, trigger, sidebar), { up: true, maxHeight: null });
  // Too tall for either side of the sidebar: capped to the room above.
  assert.deepEqual(menuPlacement({ bottom: 836, height: 400 }, trigger, sidebar), { up: true, maxHeight: 332 });
  // Right edge: kept 8 px inside the sidebar's right edge, never past 8 px inside its left edge.
  assert.equal(menuShift({ left: 150, right: 400 }, 1280), 0, "the viewport alone has room");
  assert.equal(menuShift({ left: 150, right: 400 }, sidebar), -88);
  assert.equal(menuShift({ left: 20, right: 400 }, { left: 10, right: 320 }), -2, "never past the left margin");
});

test("menuNeedsEscape: a menu leaves its clipping ancestor only when too little of it would show", () => {
  assert.equal(menuNeedsEscape(300, null), false, "not cut");
  // The page tabs' strip: one row high, so almost nothing of a 300 px menu shows.
  assert.equal(menuNeedsEscape(300, 0), true);
  assert.equal(menuNeedsEscape(300, 12), true);
  // The outline's sidebar leaves room for several rows: it keeps scrolling inside.
  assert.equal(menuNeedsEscape(300, 160), false);
  assert.equal(menuNeedsEscape(300, 332), false);
  // A short menu is judged by its own height: any cut leaves part of its few rows out of reach.
  assert.equal(menuNeedsEscape(100, 90), true);
  assert.equal(menuNeedsEscape(100, 100), false, "nothing cut");
});

test("a dialog is labelled by its title and described by its body paragraph, and renders nothing while closed", () => {
  const open = render(createElement(Dialog, { lightDismiss: false, open: true, title: "Μετονομασία", description: "Το νέο όνομα φαίνεται μόνο σε εσάς.", onClose: noop }));
  const [dialog] = open.filter((t) => t.name === "dialog");
  assert.ok(dialog);
  assert.equal(dialog.attrs.open, undefined, "opened with showModal(), never the non-modal open attribute");
  const title = open.find((t) => t.attrs.id === dialog.attrs["aria-labelledby"]);
  const body = open.find((t) => t.attrs.id === dialog.attrs["aria-describedby"]);
  assert.equal(title?.name, "h2");
  assert.equal(title?.inner, "Μετονομασία");
  assert.equal(body?.name, "p");
  assert.equal(body?.inner, "Το νέο όνομα φαίνεται μόνο σε εσάς.");

  const bare = render(createElement(Dialog, { lightDismiss: false, open: true, title: "Ιστορικό εκδόσεων", onClose: noop }));
  assert.equal(bare.find((t) => t.name === "dialog")?.attrs["aria-describedby"], undefined, "no description, no dangling reference");

  assert.equal(renderToStaticMarkup(createElement(Dialog, { lightDismiss: false, open: false, title: "Μετονομασία", onClose: noop })), "");
});

/** The one element a dialog focuses first, and the dialog's labelling. */
function focusTarget(element: ReactElement) {
  const all = render(element);
  const marked = all.filter((t) => "data-autofocus" in t.attrs);
  assert.equal(marked.length, 1, "exactly one initial focus target");
  const dialog = all.find((t) => t.name === "dialog");
  assert.ok(dialog);
  const describedBy = dialog.attrs["aria-describedby"];
  const description = describedBy === undefined ? undefined : all.find((t) => t.attrs.id === describedBy);
  return { all, target: marked[0], description: description ? description.inner : null };
}

test("a destructive confirm focuses «Άκυρο» first; any other confirm focuses its confirming button", () => {
  const destructive = focusTarget(
    createElement(ConfirmDialog, {
      open: true,
      title: "Διαγραφή ενότητας",
      message: "Η ενότητα «Υπηρεσίες» θα διαγραφεί.",
      confirmLabel: "Διαγραφή",
      destructive: true,
      onConfirm: noop,
      onCancel: noop,
    }),
  );
  assert.equal(destructive.target.name, "button");
  assert.equal(destructive.target.inner, "Άκυρο");
  assert.equal(destructive.description, "Η ενότητα «Υπηρεσίες» θα διαγραφεί.");
  const danger = destructive.all.find((t) => t.name === "button" && t.inner === "Διαγραφή");
  assert.match(danger?.attrs.class ?? "", /admin-dialog-danger/);

  const plain = focusTarget(
    createElement(ConfirmDialog, {
      open: true,
      title: "Επαναφορά",
      message: "Η τρέχουσα μορφή κρατιέται στο ιστορικό· μπορείτε να επιστρέψετε σε αυτήν.",
      onConfirm: noop,
      onCancel: noop,
    }),
  );
  assert.equal(plain.target.name, "button");
  assert.equal(plain.target.inner, "Επιβεβαίωση");
  assert.equal(plain.description, "Η τρέχουσα μορφή κρατιέται στο ιστορικό· μπορείτε να επιστρέψετε σε αυτήν.");
});

test("a prompt focuses its labelled input, and its button stays enabled when the value is empty (RS-UI-E06)", () => {
  const empty = focusTarget(
    createElement(PromptDialog, { open: true, title: "Νέο σετ στυλ", label: "Όνομα", onSubmit: noop, onCancel: noop }),
  );
  assert.equal(empty.target.name, "input");
  const label = empty.all.find((t) => t.name === "label");
  assert.equal(label?.attrs.for, empty.target.attrs.id, "the input is labelled");
  assert.equal(label?.inner, `Όνομα<span class="required-mark" aria-hidden="true"> *</span><span class="visually-hidden"> Υποχρεωτικό</span>`, "the name is required: «*» and its hidden word");
  assert.equal(empty.target.attrs["aria-invalid"], undefined, "no error before a submit");
  assert.equal(empty.all.find((t) => t.attrs.type === "submit")?.attrs.disabled, undefined, "never dead grey: an empty submit shows «Γράψτε ένα όνομα.» and focuses the field");
  assert.equal(empty.description, null, "no message, no description");

  const filled = focusTarget(
    createElement(PromptDialog, {
      open: true,
      title: "Μετονομασία",
      message: "Το όνομα φαίνεται στη λίστα «Οι ιστότοποί μου».",
      label: "Όνομα στη λίστα",
      initialValue: "Ιατρείο Α",
      onSubmit: noop,
      onCancel: noop,
    }),
  );
  assert.equal(filled.target.attrs.value, "Ιατρείο Α");
  const submit = filled.all.find((t) => t.attrs.type === "submit");
  assert.equal(submit?.attrs.disabled, undefined);
  assert.equal(submit?.inner, "Αποθήκευση");
  assert.equal(filled.description, "Το όνομα φαίνεται στη λίστα «Οι ιστότοποί μου».");
});

test("a prompt submits the trimmed value, or shows the validator's sentence", () => {
  assert.deepEqual(promptOutcome("  Κλασικό  "), { value: "Κλασικό" });
  assert.deepEqual(promptOutcome("   "), { empty: true });
  const seen: string[] = [];
  const validate = (value: string) => {
    seen.push(value);
    return value === "Κλασικό" ? "Υπάρχει ήδη σετ με αυτό το όνομα." : null;
  };
  assert.deepEqual(promptOutcome(" Κλασικό ", validate), { error: "Υπάρχει ήδη σετ με αυτό το όνομα." });
  assert.deepEqual(promptOutcome("Νέο", validate), { value: "Νέο" });
  assert.deepEqual(seen, ["Κλασικό", "Νέο"], "the validator sees the trimmed value");
});

test("an empty submit shows the prompt's own sentence, «Γράψτε ένα όνομα.» when it sets none", () => {
  assert.equal(promptEmptyError({}), "Γράψτε ένα όνομα.");
  assert.equal(promptEmptyError({ emptyError: "Γράψτε μια σημείωση." }), "Γράψτε μια σημείωση.");
  // The form answers `{ empty: true }` with that sentence (no browser here to press the button).
  const dialogs = readFileSync(resolve("src/app/admin/dialogs.tsx"), "utf8");
  assert.ok(dialogs.includes("setError(promptEmptyError(options));"), "the form shows the sentence of its options");
  for (const [file, sentence] of [["component-block.tsx", "Γράψτε μια σημείωση."], ["tab-pages.tsx", "Γράψτε έναν τίτλο."]]) {
    assert.ok(readFileSync(resolve("src/app/admin", file), "utf8").includes(`emptyError: "${sentence}"`), file);
  }
});

test("type-to-confirm focuses its input, is described by its sentence, and stays disabled until the name is typed", () => {
  const message = "Ο ιστότοπος «Ιατρείο Παπαδόπουλου» θα μεταφερθεί στον κάδο. Μπορείτε να τον επαναφέρετε από την αρχική σελίδα. Για επιβεβαίωση γράψτε το όνομά του ή το όνομα φακέλου «iatreio-papadopoulou»:";
  const { all, target, description } = focusTarget(
    createElement(TypeToConfirmDialog, {
      open: true,
      title: "Διαγραφή ιστότοπου",
      message,
      displayName: "Ιατρείο Παπαδόπουλου",
      folderName: "iatreio-papadopoulou",
      onConfirm: noop,
      onCancel: noop,
    }),
  );
  assert.equal(target.name, "input");
  assert.equal(target.attrs.value, "");
  assert.equal(all.find((t) => t.attrs.for === target.attrs.id)?.inner, `Όνομα στη λίστα<span class="required-mark" aria-hidden="true"> *</span><span class="visually-hidden"> Υποχρεωτικό</span>`);
  assert.equal(description, message);
  const confirm = all.find((t) => t.attrs.type === "submit");
  assert.equal(confirm?.inner, "Διαγραφή");
  assert.ok(confirm && "disabled" in confirm.attrs);
  assert.match(confirm?.attrs.class ?? "", /admin-dialog-danger/);
});

test("type-to-confirm folds case, accents, final sigma and spaces, and also accepts the folder name", () => {
  const name = "Ιατρείο Παπαδόπουλου";
  const folder = "iatreio-papadopoulou";
  assert.equal(typeToConfirmMatches("Ιατρείο Παπαδόπουλου", name, folder), true);
  assert.equal(typeToConfirmMatches("  ιατρειο   παπαδοπουλου ", name, folder), true, "accents, case, spaces");
  assert.equal(typeToConfirmMatches("ΙΑΤΡΕΙΟ ΠΑΠΑΔΟΠΟΥΛΟΥ", name, folder), true, "capitals");
  assert.equal(typeToConfirmMatches("iatreio-papadopoulou", name, folder), true, "the folder name");
  assert.equal(typeToConfirmMatches("IATREIO-PAPADOPOULOU", name, folder), true);
  assert.equal(typeToConfirmMatches("Δρ Παπαδόπουλος", "Δρ ΠΑΠΑΔΟΠΟΥΛΟΣ"), true, "final sigma");
  assert.equal(typeToConfirmMatches("Ιατρείο", name, folder), false, "part of the name");
  assert.equal(typeToConfirmMatches("", name, folder), false);
  assert.equal(typeToConfirmMatches("   ", name, folder), false);
  assert.equal(typeToConfirmMatches("iatreio-papadopoulou", name), false, "no folder name given");
  // Punctuation is read as a space: the deletion is reversible, so exact punctuation is not asked for.
  assert.equal(typeToConfirmMatches("Ιατρείο Παπαδόπουλου.", name, folder), true, "a stray full stop");
  assert.equal(typeToConfirmMatches("Δρ Παπαδόπουλος", "Δρ. Παπαδόπουλος"), true, "a missing full stop");
  assert.equal(typeToConfirmMatches("Δρ.Παπαδόπουλος", "Δρ. Παπαδόπουλος"), true);
  assert.equal(typeToConfirmMatches("iatreio papadopoulou", name, folder), true, "the folder name with spaces");
  assert.equal(typeToConfirmMatches("Ιατρείο Παπαδόπουλου Β", name, folder), false, "more than the name");
  assert.equal(typeToConfirmMatches("...", name, folder), false, "punctuation alone");
  assert.match(TYPE_TO_CONFIRM_MISMATCH, /^[Α-Ω].*\.$/u, "a full Greek sentence");
});

/** Four 40 px rows from y = 100. */
const ROWS = [0, 1, 2, 3].map((i) => ({ top: 100 + i * 40, height: 40 }));

test("a press that moves less than 4 px is a click: no drag, no move, the menu opens", () => {
  let press = reorderStart(1, 0, 10, 110);
  press = reorderMove(press, 12, 113, ROWS);
  assert.equal(press.dragging, false);
  assert.equal(reorderLine(press, ROWS, 100), null);
  assert.deepEqual(reorderEnd(press), { wasDrag: false, move: null });
});

test("a touch or pen press that drifts less than 10 px is a tap: the menu opens; past 10 px it drags", () => {
  for (const type of ["touch", "pen"]) {
    let tap = reorderStart(1, 0, 10, 110, type);
    tap = reorderMove(tap, 16, 119, ROWS);
    assert.equal(tap.dragging, false, type);
    assert.deepEqual(reorderEnd(tap), { wasDrag: false, move: null }, "the click is not swallowed");
    let drag = reorderStart(1, 0, 10, 110, type);
    drag = reorderMove(drag, 10, 230, ROWS);
    assert.deepEqual(reorderEnd(drag), { wasDrag: true, move: { from: 0, to: 2 } }, type);
  }
  // A mouse keeps the 4 px threshold (and is the default).
  assert.equal(reorderMove(reorderStart(1, 0, 10, 110, "mouse"), 10, 115, ROWS).dragging, true);
});

test("a drag past the threshold follows the insertion gap and moves the row on release", () => {
  let press = reorderStart(1, 0, 10, 110);
  press = reorderMove(press, 10, 230, ROWS);
  assert.equal(press.dragging, true);
  assert.equal(press.insertion, 3, "above the last row's middle (240)");
  assert.equal(reorderLine(press, ROWS, 100), 120, "at the top of the last row, from the list's top");
  assert.deepEqual(reorderEnd(press), { wasDrag: true, move: { from: 0, to: 2 } });

  press = reorderMove(press, 10, 300, ROWS);
  assert.equal(press.insertion, 4, "below every row");
  assert.equal(reorderLine(press, ROWS, 100), 160, "at the bottom of the last row");
  assert.deepEqual(reorderEnd(press), { wasDrag: true, move: { from: 0, to: 3 } });

  let up = reorderStart(1, 3, 10, 230);
  up = reorderMove(up, 10, 90, ROWS);
  assert.deepEqual(reorderEnd(up), { wasDrag: true, move: { from: 3, to: 0 } });
});

test("a drag that ends where it started moves nothing and draws no line, but still swallows the click", () => {
  let press = reorderStart(1, 1, 10, 150);
  press = reorderMove(press, 10, 170, ROWS);
  assert.equal(press.dragging, true);
  assert.equal(press.insertion, 2, "the gap just below the row itself");
  assert.equal(reorderLine(press, ROWS, 100), null);
  assert.deepEqual(reorderEnd(press), { wasDrag: true, move: null });
  // Once dragging, moving back within the threshold keeps it a drag.
  press = reorderMove(press, 10, 151, ROWS);
  assert.equal(press.dragging, true);
});

test("a drag near the scroll container's edge scrolls it", () => {
  assert.equal(edgeScrollDelta(110, 100, 700), -EDGE_SCROLL_STEP_PX);
  assert.equal(edgeScrollDelta(680, 100, 700), EDGE_SCROLL_STEP_PX);
  assert.equal(edgeScrollDelta(400, 100, 700), 0);
  assert.equal(edgeScrollDelta(110, 100, 160), 0, "a container too short for two zones never scrolls");
});

/** Frames run by hand: `next()` runs the one pending frame, as the browser would on its next paint. */
function manualFrames() {
  const pending = new Map<number, () => void>();
  let last = 0;
  return {
    clock: {
      request: (callback: () => void) => {
        pending.set(++last, callback);
        return last;
      },
      cancel: (handle: number) => void pending.delete(handle),
    },
    get pending() {
      return pending.size;
    },
    next() {
      const [handle, callback] = [...pending][0] ?? [];
      assert.ok(callback, "a frame is pending");
      pending.delete(handle!);
      callback();
    },
  };
}

/** A scroll container 600 px tall on screen (100…700) over `max` px of scrollable content. */
function scrollBox(max: number) {
  const box = { position: 0, steps: [] as number[] };
  const target = {
    bounds: () => ({ top: 100, bottom: 700 }),
    scrollBy: (delta: number) => {
      const next = Math.min(max, Math.max(0, box.position + delta));
      if (next === box.position) return false;
      box.steps.push(delta);
      box.position = next;
      return true;
    },
  };
  return { box, target };
}

test("a pointer held still in an edge zone keeps the list scrolling frame by frame, the line re-measured each time", () => {
  const frames = manualFrames();
  const { box, target } = scrollBox(1000);
  box.position = 500;
  let y: number | null = 110;
  let measured = 0;
  const edge = edgeScroller(target, () => y, () => measured++, frames.clock);

  edge.nudge();
  edge.nudge();
  assert.equal(frames.pending, 1, "one loop, however many moves nudge it");
  for (let i = 0; i < 5; i++) frames.next();
  assert.deepEqual(box.steps, Array(5).fill(-EDGE_SCROLL_STEP_PX), "five frames, no pointer move in between");
  assert.equal(measured, 5, "the rows are re-measured after every step");
  assert.equal(frames.pending, 1, "still going while the pointer rests there");

  y = 400;
  frames.next();
  assert.equal(frames.pending, 0, "leaving the zone stops it");
  assert.equal(box.steps.length, 5);

  y = 690;
  edge.nudge();
  frames.next();
  assert.equal(box.steps.at(-1), EDGE_SCROLL_STEP_PX, "the bottom zone scrolls down");
  y = null;
  frames.next();
  assert.equal(frames.pending, 0, "the drag ended: no more frames");

  y = 110;
  edge.nudge();
  edge.stop();
  assert.equal(frames.pending, 0, "stop() cancels the pending frame");
});

test("the edge scroll stops at the end of the list, and does not start outside a zone", () => {
  const frames = manualFrames();
  const { box, target } = scrollBox(20);
  const edge = edgeScroller(target, () => 690, () => {}, frames.clock);
  edge.nudge();
  frames.next();
  frames.next();
  frames.next();
  assert.equal(box.position, 20);
  assert.equal(frames.pending, 0, "nothing left to scroll: the loop ends instead of spinning");

  const idle = edgeScroller(scrollBox(1000).target, () => 400, () => {}, frames.clock);
  idle.nudge();
  assert.equal(frames.pending, 0, "a move in the middle schedules nothing");
});

test("the edge zones sit on the part of the scroll container that is on screen", () => {
  assert.deepEqual(visibleBand(100, 700, 800), { top: 100, bottom: 700 });
  assert.deepEqual(visibleBand(-300, 2000, 800), { top: 0, bottom: 800 }, "a container taller than the window: the window's edges");
});

test("a local restore saves a pending edit first, so the history keeps the version it replaces", () => {
  const shell = editorShellSource();
  const body = shell.slice(shell.indexOf("async function handleRestore"));
  // Audit 37, A-3: the save first, and a question (not a silent restore) when that save fails.
  const flushAt = body.indexOf("if (!(await keepUnsavedWork())) return;");
  const restoreAt = body.indexOf("controller.restore(restored)");
  assert.ok(flushAt > 0 && flushAt < restoreAt, "the flush runs before the restore's save");
  const keep = shell.slice(shell.indexOf("async function keepUnsavedWork"), shell.indexOf("async function handleLoadVersion"));
  assert.match(keep, /if \(await controller\.flushBeforeReplace\(\)\) return true;\s+return confirm\(/);
  const load = shell.slice(shell.indexOf("async function handleLoadVersion"));
  assert.ok(load.indexOf("keepUnsavedWork()") < load.indexOf("controller.loadVersion(restored)"), "«Προεπισκόπηση» saves first too");
});
