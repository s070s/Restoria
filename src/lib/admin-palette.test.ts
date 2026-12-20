import assert from "node:assert/strict";
import { test } from "node:test";
import { ADMIN_COLORS, ADMIN_PALETTE, ADMIN_PALETTE_DARK, ADMIN_TOKENS_CSS, adminColorVar, type AdminColor } from "./admin-palette";
import { contrastRatio } from "./contrast";
import { MENU_STYLES } from "@/app/admin/menubar";
import { OUTLINE_STYLES } from "@/app/admin/outline";
import { PAGE_TABS_STYLES } from "@/app/admin/panels/page-tabs";
import { SHELL_STYLES } from "@/app/admin/shell/shell-styles";

type Palette = Readonly<Record<AdminColor, string>>;

/** [foreground, background, where it is used] — every text colour the admin
 *  stylesheet draws, on the background it is drawn on. */
function textPairs(P: Palette): [fg: string, bg: string, use: string][] {
  return [
    [P.ink, P.surface, "body text"],
    [P.ink, P.surfaceAlt, "text on a recessed panel (JSON view)"],
    [P.muted, P.surface, "field descriptions, commit hashes, drop-zone hint"],
    [P.muted, P.surfaceAlt, "descriptions inside a recessed panel"],
    [P.subtle, P.surface, "header subtitle"],
    [P.ok, P.surface, "success text"],
    [P.danger, P.surface, "error text"],
    [P.danger, P.dangerBg, "the failure list inside the contrast banner"],
    [P.warnInk, P.warnBg, "warning text"],
    [P.surface, P.ink, "the active chip's label (locale, page, category)"],
    [P.surface, P.ok, "the history list's «τελευταία δημοσιευμένη» badge"],
    [P.onAccent, P.accent, "primary button labels"],
    [P.accent, P.surface, "the current location and links"],
    [P.accent, P.surfaceAlt, "links on a recessed panel"],
    [P.ink, P.accentBg, "the selected outline row's text"],
    [P.accent, P.accentBg, "the selected outline row's position number"],
    // Plan 62 Phase 5 (option B): the app background, the accent's ink, the success pill.
    [P.ink, P.page, "text on the app background"],
    [P.muted, P.page, "hints on the app background"],
    [P.accentInk, P.accentBg, "a selected chip, row or tab's text"],
    [P.accentInk, P.surface, "links"],
    [P.ok, P.okBg, "the «Online ✓» pill"],
  ];
}

const SCHEMES: [name: string, palette: Palette][] = [
  ["light", ADMIN_PALETTE],
  ["dark", ADMIN_PALETTE_DARK],
];

test("every admin text colour reaches WCAG AA (4.5:1) on its background, in both schemes", () => {
  for (const [scheme, palette] of SCHEMES) {
    for (const [fg, bg, use] of textPairs(palette)) {
      const ratio = contrastRatio(fg, bg);
      assert.ok(ratio >= 4.5, `${scheme} — ${use}: ${fg} on ${bg} is ${ratio.toFixed(2)}:1, under the 4.5:1 AA minimum`);
    }
  }
});

test("the focus ring and the selection's accent reach 3:1 on the page and on a recessed panel, in both schemes", () => {
  for (const [scheme, P] of SCHEMES) {
    for (const ring of [P.focus, P.accent]) {
      for (const bg of [P.surface, P.surfaceAlt]) {
        const ratio = contrastRatio(ring, bg);
        assert.ok(ratio >= 3, `${scheme}: ${ring} on ${bg} is ${ratio.toFixed(2)}:1, under the 3:1 minimum`);
      }
    }
  }
});

test("control borders reach 3:1 on every background a control sits on (WCAG 1.4.11), in both schemes", () => {
  for (const [scheme, P] of SCHEMES) {
    for (const bg of [P.surface, P.surfaceAlt, P.page]) {
      const ratio = contrastRatio(P.control, bg);
      assert.ok(ratio >= 3, `${scheme}: control ${P.control} on ${bg} is ${ratio.toFixed(2)}:1, under the 3:1 minimum`);
    }
  }
});

/** The first rule of a stylesheet whose selector list is exactly `selector` (a rule starts its line). */
function ruleBody(styles: string, selector: string): string {
  const start = styles.indexOf(`\n${selector} {`);
  assert.ok(start >= 0, `no rule for ${selector}`);
  return styles.slice(start, styles.indexOf("}", start));
}

test("UXF2 B7-17: a control that is only its edge (the page select, ⋯ menus, the menu trigger, the outline handles, the command field, the icon tools) draws it in the 3:1 control colour", () => {
  const edges: [styles: string, selector: string][] = [
    [PAGE_TABS_STYLES, ".page-select"],
    [PAGE_TABS_STYLES, ".page-tab-menu"],
    [PAGE_TABS_STYLES, ".page-tab-more"],
    [MENU_STYLES, ".admin-menu-trigger"],
    [OUTLINE_STYLES, ".outline-handle"],
    [OUTLINE_STYLES, ".outline-insert-button"],
    [SHELL_STYLES, ".editor-command-field"],
    [SHELL_STYLES, ".editor-tool"],
  ];
  for (const [styles, selector] of edges) {
    const body = ruleBody(styles, selector);
    assert.ok(body.includes("var(--rs-control)"), `${selector} draws its edge in --rs-control`);
    assert.ok(!/solid var\(--rs-border\)|border-color: var\(--rs-border\)/.test(body), `${selector} keeps no 1.6:1 edge`);
  }
  // The colour itself reaches 3:1 on every neighbour (the test above): light and dark.
});

test("the focus ring and the accent reach 3:1 on the app background, in both schemes", () => {
  for (const [scheme, P] of SCHEMES) {
    for (const ring of [P.focus, P.accent]) {
      const ratio = contrastRatio(ring, P.page);
      assert.ok(ratio >= 3, `${scheme}: ${ring} on ${P.page} is ${ratio.toFixed(2)}:1, under the 3:1 minimum`);
    }
  }
});

test("the grey this palette replaced really was under the line", () => {
  // #777 on white — the `.field-desc` colour before this palette existed.
  // Pins that the 4.5 threshold above discriminates, so the test cannot go
  // vacuous by accident.
  assert.ok(contrastRatio("#777777", ADMIN_PALETTE.surface) < 4.5);
  assert.ok(contrastRatio(ADMIN_PALETTE.muted, ADMIN_PALETTE.surface) >= 4.5);
});

test("every token is a plain 6-digit hex (contrastRatio parses nothing else), and both schemes name the same tokens", () => {
  for (const [scheme, palette] of SCHEMES) {
    for (const [name, value] of Object.entries(palette)) {
      assert.match(value, /^#[0-9a-f]{6}$/, `${scheme} ${name} must be a lower-case #rrggbb value`);
    }
  }
  assert.deepEqual(Object.keys(ADMIN_PALETTE_DARK).sort(), Object.keys(ADMIN_PALETTE).sort());
});

test("the stylesheets' colours are variables, defined for both schemes on :root", () => {
  assert.equal(adminColorVar("surfaceAlt"), "--rs-surface-alt");
  assert.equal(ADMIN_COLORS.ink, "var(--rs-ink)");
  assert.equal(ADMIN_COLORS.onAccent, "var(--rs-on-accent)");
  const dark = ADMIN_TOKENS_CSS.indexOf("@media (prefers-color-scheme: dark)");
  assert.ok(dark > 0, "a dark block");
  for (const name of Object.keys(ADMIN_PALETTE) as AdminColor[]) {
    assert.ok(ADMIN_TOKENS_CSS.slice(0, dark).includes(`${adminColorVar(name)}: ${ADMIN_PALETTE[name]};`), `light ${name}`);
    assert.ok(ADMIN_TOKENS_CSS.slice(dark).includes(`${adminColorVar(name)}: ${ADMIN_PALETTE_DARK[name]};`), `dark ${name}`);
  }
  assert.match(ADMIN_TOKENS_CSS, /color-scheme: light;[\s\S]*color-scheme: dark;/);
});

test("the manual theme switch wins over the system setting: light under the system's dark, dark always", () => {
  assert.match(ADMIN_TOKENS_CSS, /@media \(prefers-color-scheme: dark\) \{\s*:root:not\(\[data-theme="light"\]\) \{/);
  const manualDark = ADMIN_TOKENS_CSS.indexOf(`:root[data-theme="dark"] {`);
  assert.ok(manualDark > 0, "a manual dark block");
  for (const name of Object.keys(ADMIN_PALETTE) as AdminColor[]) {
    assert.ok(ADMIN_TOKENS_CSS.slice(manualDark).includes(`${adminColorVar(name)}: ${ADMIN_PALETTE_DARK[name]};`), `manual dark ${name}`);
  }
  for (const token of ["--rs-radius-md: 10px", "--rs-radius-lg: 14px", "--rs-radius-xl: 18px", "--rs-control-h: 38px", "--rs-input-h: 42px"]) {
    assert.ok(ADMIN_TOKENS_CSS.includes(token), token);
  }
});
