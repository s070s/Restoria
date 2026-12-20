import assert from "node:assert/strict";
import { test } from "node:test";
import { childHeading } from "@/lib/heading-level";
import { resolveKeyword } from "@/lib/keyword";
import { SECTION_CATEGORIES, SECTION_TYPES } from "@/lib/section-types";
import { resolveTone, SECTION_TONES, toneClass } from "@/lib/tone";

/**
 * The small shared pieces every section variant is built from (plan 34, DESIGN §5.1): one keyword reader, one
 * heading rule, one tone map, and the insert picker's categories.
 */

test("resolveKeyword: a listed value wins, anything else is the fallback", () => {
  const layouts = ["split", "centered", "text-only"] as const;
  assert.equal(resolveKeyword("centered", layouts, "split"), "centered");
  assert.equal(resolveKeyword("split", layouts, "split"), "split");
  for (const other of [undefined, null, "", "Centered", "diagonal", 1, true, {}, ["centered"]]) {
    assert.equal(resolveKeyword(other, layouts, "split"), "split", JSON.stringify(other));
  }
});

test("childHeading: one level below the section's own heading, never past h6", () => {
  assert.equal(childHeading("h1"), "h2");
  assert.equal(childHeading("h2"), "h3");
  assert.equal(childHeading("h5"), "h6");
  assert.equal(childHeading("h6"), "h6");
});

test("tone: plain adds nothing, surface is today's literal bg-surface, and a stored value is read as a keyword", () => {
  assert.deepEqual([...SECTION_TONES], ["plain", "surface", "tint", "fade", "glow"]);
  assert.equal(toneClass("plain"), "");
  assert.equal(toneClass("surface"), "bg-surface");
  // Plan 62's presets read the theme stylesheet's variables, with the surface colour as their fallback.
  assert.match(toneClass("tint"), /var\(--tone-tint,var\(--surface\)\)/);
  assert.match(toneClass("fade"), /var\(--tone-fade,var\(--surface\)\)/);
  assert.match(toneClass("glow"), /var\(--tone-glow,var\(--surface\)\)/);
  assert.equal(resolveTone("plain", "surface"), "plain");
  assert.equal(resolveTone(undefined, "surface"), "surface", "a section that never stored a tone keeps its default");
  assert.equal(resolveTone("dark", "plain"), "plain");
});

test("section categories: the picker's tabs in order, and every section type sits in one of them (never the blocks tab)", () => {
  assert.deepEqual(
    SECTION_CATEGORIES.map((c) => c.label),
    [
      "Κείμενο & πληροφορίες",
      "Εικόνες & χάρτης",
      "Υπηρεσίες",
      "Επικοινωνία & κρατήσεις",
      "Κεντρική εικόνα",
      "Παρουσίαση",
      "Εμπιστοσύνη",
      "Κοινές ενότητες",
      "Από την αρχή",
    ],
  );
  for (const { label } of SECTION_CATEGORIES) {
    assert.doesNotMatch(label, /ραντεβού|τραπέζ/i, `${label}: both verticals share the picker's tabs`);
  }
  const ids = new Set<string>(SECTION_CATEGORIES.map((c) => c.id));
  assert.equal(ids.size, SECTION_CATEGORIES.length, "category ids are unique");
  for (const { type, category } of SECTION_TYPES) {
    assert.ok(ids.has(category), `${type}: unknown category ${category}`);
    assert.notEqual(category, "blocks", `${type}: the blocks tab lists shared blocks, not section types`);
  }
  assert.equal(SECTION_TYPES.find((t) => t.type === "doctor-hero")?.category, "hero");
});
