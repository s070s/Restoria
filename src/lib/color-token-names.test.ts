import assert from "node:assert/strict";
import { test } from "node:test";
import { BASE_PALETTE, EDITABLE_COLOR_TOKENS } from "@/lib/base-palette";
import {
  COLOR_TOKEN_DETAIL_GROUP,
  COLOR_TOKEN_MAIN_GROUP,
  colorTokenGroups,
  colorTokenName,
  contrastBehindName,
  SECTION_BAND_COLOR_NAMES,
} from "@/lib/color-token-names";
import { SECTION_BAND_COLORS } from "@/lib/section-look";
import { ENGLISH_AREAS } from "@/lib/ui-text/english";
import { setUiLanguage, ui } from "@/lib/ui-text";

/** Every English entry of the editor, merged. */
const ENGLISH: Record<string, string> = Object.assign({}, ...Object.values(ENGLISH_AREAS));

/** The palette entries that are colours (the lengths `--radius` and `--section-y` are not). */
const COLOR_TOKENS = Object.keys(BASE_PALETTE).filter((name) => name !== "radius" && name !== "section-y");

test("every colour token the style editor lists has a Greek role name and an English one", () => {
  for (const token of new Set([...EDITABLE_COLOR_TOKENS, ...COLOR_TOKENS])) {
    const name = colorTokenName(`--${token}`);
    assert.ok(name, `--${token} has a role name`);
    assert.doesNotMatch(name, /^--/, `--${token}: the name is words, not the token`);
    assert.ok(ENGLISH[name], `--${token} («${name}») has an English entry`);
  }
});

test("a token with no role name shows as itself; the two examples read as the Owner expects", async () => {
  assert.equal(colorTokenName("--my-own-colour"), "--my-own-colour");
  assert.equal(colorTokenName("--popover-foreground"), "Κείμενο σε αναδυόμενα πλαίσια");
  assert.equal(colorTokenName("--ring"), "Περίγραμμα εστίασης");
  await setUiLanguage("en");
  try {
    assert.equal(ui(colorTokenName("--popover-foreground")), "Text in pop-ups");
    assert.equal(ui(colorTokenName("--ring")), "Focus outline");
  } finally {
    await setUiLanguage("el");
  }
});

test("the colours are grouped: 6 main ones first, every other one in the details", () => {
  const tokens = ["--ring", "--background", "--chart-1", "--foreground", "--gold", "--surface", "--muted-foreground", "--destructive", "--mine"];
  const groups = colorTokenGroups(tokens);
  assert.deepEqual(groups.map((group) => group.id), [COLOR_TOKEN_MAIN_GROUP, COLOR_TOKEN_DETAIL_GROUP]);
  assert.equal(groups[0].tokens.length, 6);
  assert.deepEqual(groups[1].tokens, ["--ring", "--chart-1", "--mine"], "the order of the theme is kept");
  assert.deepEqual(colorTokenGroups(["--ring"]).map((group) => group.id), [COLOR_TOKEN_DETAIL_GROUP], "an empty group is left out");
});

test("every section band colour has a Greek and an English name, in words, and the contrast notice names a band by it (UXF-06 review 2)", () => {
  for (const color of SECTION_BAND_COLORS) {
    const name = SECTION_BAND_COLOR_NAMES[color];
    assert.ok(name, `${color} has a name`);
    assert.doesNotMatch(name, /^--/);
    assert.ok(ENGLISH[name], `${color} («${name}») has an English entry`);
    assert.equal(contrastBehindName(`--${color}`).startsWith("--"), false, `${color}: the notice names it in words`);
  }
  assert.equal(contrastBehindName("--tint"), "Απόχρωση χρώματος");
  assert.equal(contrastBehindName("--muted"), "Ήπιο", "the band's name, as the section look editor says it");
  assert.equal(contrastBehindName("--background"), colorTokenName("--background"));
});
