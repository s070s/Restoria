import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { sectionDocument } from "@/app/admin/component-preview";
import { PREVIEW_CONTENT } from "@/app/admin/preview/protocol";
import { Part } from "@/lib/parts/schema";
import { applyStyleSet, STYLE_SETS, styleSetMatches, styleSetRefusal, type StyleSet } from "@/lib/parts/style-sets";
import { PARTS_SECTION_TYPE } from "@/lib/parts/tokens";
import { readParentMessage } from "@/lib/preview-messages";
import { parseContent, type Content } from "@/lib/schema";
import type { SectionEntry } from "@/lib/section-ops";
import { renderPreview, TEST_EDITOR } from "@/lib/test-fixtures/preview-canvas";

/*
 * The builder's last pieces (plan 42 phase 4): «Γρήγορα», the ready style sets of a box (`style-sets.ts`), and the
 * preview frame's bare drawing of one component, which «Ενημέρωση» shows side by side (`component-preview.tsx`).
 */

const HERE = fileURLToPath(new URL(".", import.meta.url));
const DOCTOR = parseContent(JSON.parse(readFileSync(join(HERE, "..", "..", "content", "examples", "doctor.content.json"), "utf8")));

/** A saved component alone, as the preview frame draws it: its `props` (its tree as `root`) as a «Σύνθεση». */
const componentDocument = (content: Content, props: Record<string, unknown>): Content =>
  sectionDocument(content, { type: PARTS_SECTION_TYPE, props } as SectionEntry);

const set = (id: string): StyleSet => {
  const found = STYLE_SETS.find((entry) => entry.id === id);
  assert.ok(found, id);
  return found;
};

/** A box with a title and a muted small text. */
function box(): Part {
  return Part.parse({
    id: "card",
    kind: "box",
    children: [
      { id: "title", kind: "text", props: { role: "title", text: { el: "Τίτλος", en: "Title" } } },
      { id: "note", kind: "text", props: { role: "small", text: { el: "Σημείωση", en: "Note" } }, style: { textColor: "muted" } },
    ],
  });
}

test("every style set has a short name and sets only tokens a box has", () => {
  assert.ok(STYLE_SETS.length >= 3);
  for (const entry of STYLE_SETS) {
    assert.ok(entry.label.split(" ").length <= 2, entry.label);
    const applied = applyStyleSet(box(), entry, "desktop");
    assert.ok(Part.safeParse(applied).success, entry.id);
    assert.ok(styleSetMatches(applied, entry, "desktop"), entry.id);
  }
});

test("a set on the desktop writes the base; on the phone only the spacing tokens become the phone's own", () => {
  const card = set("card");
  const desktop = applyStyleSet(box(), card, "desktop") as Part & { style?: Record<string, unknown> };
  assert.deepEqual(desktop.style, { background: "surface", border: "line", radius: "m", shadow: "soft", padding: "l", gap: "s" });

  const phone = applyStyleSet(box(), card, "phone") as Part & { style?: Record<string, unknown>; phone?: Record<string, unknown> };
  // Colours and frame are the same on every device (as their chips); spacing is saved for the phone.
  assert.deepEqual(phone.style, { background: "surface", border: "line", radius: "m", shadow: "soft" });
  assert.deepEqual(phone.phone, { padding: "l", gap: "s" });
  assert.ok(styleSetMatches(phone, card, "phone"));
  assert.equal(styleSetMatches(phone, card, "desktop"), false, "the desktop keeps its own spacing");

  // The same set again on the desktop: the phone's values now equal what it inherits, and only the base keeps them.
  const both = applyStyleSet(phone, card, "desktop") as Part & { phone?: Record<string, unknown> };
  assert.ok(styleSetMatches(both, card, "phone"));
});

test("«Ήσυχο» takes the frame away again", () => {
  const quiet = applyStyleSet(applyStyleSet(box(), set("card"), "desktop"), set("quiet"), "desktop") as Part & { style?: Record<string, unknown> };
  assert.equal(quiet.style?.background, "none");
  assert.equal(quiet.style?.border, "none");
  assert.equal(quiet.style?.shadow, "none");
  assert.equal(quiet.style?.padding, "l", "a set leaves the tokens it does not name");
});

test("§2.5: a set whose colours would not read is refused, with the reason", () => {
  assert.equal(styleSetRefusal({}, box(), set("card")), null, "a surface reads in the base palette, muted text too");
  assert.equal(styleSetRefusal({}, box(), set("quiet")), null, "no background of its own: nothing to check");
  const accent = styleSetRefusal({}, box(), set("accent"));
  assert.deepEqual(accent, { why: "inner-text", shortfall: "on-accent" }, "the muted text could not keep its colour on the accent");
  const plain = Part.parse({ id: "b", kind: "box", children: [{ id: "t", kind: "text", props: { text: { el: "Α", en: "A" } } }] });
  assert.equal(styleSetRefusal({}, plain, set("accent")), null);
  const unreadable = { "--gold": { light: "#777777", dark: "#777777" }, "--primary-foreground": { light: "#7a7a7a", dark: "#7a7a7a" } };
  const refusal = styleSetRefusal(unreadable, plain, set("accent"));
  assert.ok(refusal && refusal.why === "background" && refusal.shortfall.ratio < 4.5);
  // A box inside with a background of its own keeps its texts off the outer box's colour.
  const inner = Part.parse({ id: "o", kind: "box", children: [{ ...box(), style: { background: "surface" } }] });
  assert.equal(styleSetRefusal({}, inner, set("accent")), null);
});

test("the frame's bare drawing passes the message check, and a wrong value of it does not", () => {
  const message = {
    source: PREVIEW_CONTENT,
    content: { pages: [{ slug: "home", sections: [] }] },
    activePageSlug: "home",
    locale: "el",
    stagedMedia: {},
    mediaBase: null,
    publicBase: null,
    liveFonts: false,
  };
  assert.equal(readParentMessage({ ...message, editor: { ...TEST_EDITOR, bare: true } })?.source === PREVIEW_CONTENT, true);
  assert.equal(readParentMessage({ ...message, editor: { ...TEST_EDITOR, bare: "yes" } }), null);
});

test("«Ενημέρωση» draws a component alone: its parts, without the site's header and footer", () => {
  const props = { partsVersion: 1, root: { ...box(), id: "root" } };
  const document = componentDocument(DOCTOR, props);
  assert.equal(document.pages.length, 1);
  const slug = document.pages[0].slug;
  const bare = renderPreview(document, slug, { editor: { editable: false, bare: true } });
  assert.match(bare, /Τίτλος/);
  assert.match(bare, /Σημείωση/);
  assert.doesNotMatch(bare, /<header|<footer/);
  const full = renderPreview(document, slug, { editor: { editable: false } });
  assert.match(full, /<footer/, "the editor's own preview keeps the site around the sections");
});
