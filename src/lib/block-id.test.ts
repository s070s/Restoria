import assert from "node:assert/strict";
import { test } from "node:test";
import { blockIdHint, blockInUse, hiddenBlockPagesText, normalizeBlockId, pagesPlacingBlock, UNUSABLE_BLOCK_NAME, validateBlockId } from "./block-id";
import { sourceText } from "./test-fixtures/spec-harness";
import type { Content } from "./schema";

test("normalizeBlockId makes a plain lower-case ASCII id out of a typed name", () => {
  assert.equal(normalizeBlockId("Hero Banner"), "hero-banner");
  assert.equal(normalizeBlockId("  Hero   Banner!! "), "hero-banner", "trimmed, runs of anything else become one dash");
  assert.equal(normalizeBlockId("Résumé Note (2)"), "resume-note-2", "diacritics are stripped");
  assert.equal(normalizeBlockId("booking_modal"), "booking-modal", "an underscore is not kept");
  assert.equal(normalizeBlockId("--a--"), "a", "dashes are trimmed off both ends");
  assert.equal(normalizeBlockId("ＡＢＣ １２３"), "abc-123", "full-width forms fold to ASCII (NFKD)");
});

test("normalizeBlockId spells a Greek name in Latin instead of losing it", () => {
  assert.equal(normalizeBlockId("Ώρες λειτουργίας"), "ores-leitourgias");
  assert.equal(normalizeBlockId("ΩΡΕΣ ΛΕΙΤΟΥΡΓΙΑΣ"), "ores-leitourgias", "capitals, and the final sigma");
  assert.equal(normalizeBlockId("Μενού 2"), "menou-2", "«ου» is «ou»");
  assert.equal(normalizeBlockId("Κράτηση ραντεβού"), "kratisi-rantevou");
  assert.equal(normalizeBlockId("Ψάρι & Χταπόδι"), "psari-chtapodi");
});

test("normalizeBlockId is empty when nothing usable is left, and idempotent", () => {
  for (const nothing of ["", "   ", "---", "!!!", "…", "日本語"]) {
    assert.equal(normalizeBlockId(nothing), "", JSON.stringify(nothing));
  }
  for (const name of ["Hero Banner", "Ώρες λειτουργίας", "a-b-c", "x1"]) {
    const once = normalizeBlockId(name);
    assert.equal(normalizeBlockId(once), once, `${name} → ${once} normalises to itself`);
  }
});

test("validateBlockId asks for a name when there is none, and refuses one already taken", () => {
  assert.equal(validateBlockId("", ["hero"]), "Γράψτε ένα όνομα.");
  assert.equal(validateBlockId("   ", []), "Γράψτε ένα όνομα.", "an all-blank raw value is no name either");
  assert.equal(validateBlockId("hero", ["hero", "footer"]), "Υπάρχει ήδη κοινή ενότητα με αυτό το όνομα.");
  assert.equal(validateBlockId("hero-2", ["hero", "footer"]), null);
  assert.equal(validateBlockId("hero", []), null);
});

test("blockInUse: a block is in use while a page or the unassigned list places it, or an element opens it", () => {
  type Usage = Pick<Content, "pages" | "unassigned" | "blocks">;
  const blocks = {
    footer: { type: "prose", props: {}, hidden: false },
    popup: { type: "prose", props: {}, hidden: true },
  } as unknown as Content["blocks"];
  const page = (sections: unknown[]) => ({ slug: "home", sections }) as unknown as Content["pages"][number];
  const opener = { type: "freeform", props: { elements: [{ type: "button", modalBlockId: "popup" }] } };
  const usage = (pages: Content["pages"], unassigned: unknown[] = [], extra = {}): Usage =>
    ({ pages, unassigned, blocks: { ...blocks, ...extra } }) as unknown as Usage;

  // Nothing points at either block: both may go.
  assert.equal(blockInUse(usage([page([{ type: "prose", props: {} }])]), "footer"), false);
  assert.equal(blockInUse(usage([page([{ type: "prose", props: {} }])]), "popup"), false);
  // A synced or copied placement on a page, or one waiting in the unassigned list.
  assert.equal(blockInUse(usage([page([{ $ref: "footer", mode: "synced", props: null }])]), "footer"), true);
  assert.equal(blockInUse(usage([page([{ $ref: "footer", mode: "copy", props: {} }])]), "footer"), true);
  assert.equal(blockInUse(usage([], [{ $ref: "footer", mode: "synced", props: null }]), "footer"), true);
  // A freeform element opens it as a pop-up, from a page section or from another block.
  assert.equal(blockInUse(usage([page([opener])]), "popup"), true);
  assert.equal(blockInUse(usage([], [], { menu: { ...opener, hidden: false } }), "popup"), true);
  // Its own elements opening itself do not keep it: nothing else could reach it.
  assert.equal(blockInUse(usage([], [], { popup: { ...opener, hidden: true } }), "popup"), false);
  // Another block's placement says nothing about this one.
  assert.equal(blockInUse(usage([page([{ $ref: "popup", mode: "synced", props: null }])]), "footer"), false);
});

test("pagesPlacingBlock names each page that places the block once, in page order (audit 38 FREE-4)", () => {
  const pages = [
    { slug: "home", sections: [{ $ref: "popup", mode: "synced", props: null }, { $ref: "popup", mode: "copy", props: {} }] },
    { slug: "contact", sections: [{ type: "prose", props: {} }] },
    { slug: "about", nav: { label: { el: "Ο Ιατρός", en: "" } }, sections: [{ $ref: "popup", mode: "copy", props: {} }] },
  ] as unknown as Content["pages"];
  assert.deepEqual(pagesPlacingBlock({ pages }, "popup"), ["Αρχική", "Ο Ιατρός"]);
  assert.deepEqual(pagesPlacingBlock({ pages }, "other"), []);
  assert.match(hiddenBlockPagesText("Αρχική, Ο Ιατρός"), /δεν εμφανίζεται στις σελίδες .*: Αρχική, Ο Ιατρός\./);
});

test("a typed name with nothing usable says what to type, not «Γράψτε ένα όνομα.» (audit 38 FREE-10)", () => {
  assert.equal(validateBlockId("", [], "!!!"), UNUSABLE_BLOCK_NAME);
  assert.equal(validateBlockId(normalizeBlockId("日本語"), [], "日本語"), UNUSABLE_BLOCK_NAME);
  assert.equal(validateBlockId("", [], "  "), "Γράψτε ένα όνομα.");
  assert.equal(blockIdHint("!!!", ""), UNUSABLE_BLOCK_NAME);
  assert.equal(blockIdHint("", ""), "Θα αποθηκευτεί με το όνομα: —");
  assert.equal(blockIdHint("Ώρες", "ores"), "Θα αποθηκευτεί με το όνομα: ores");
  // «Αποθήκευση» follows the id that would be saved, not the raw text.
  assert.match(sourceText("src/app/admin/outline.tsx") + sourceText("src/app/admin/outline-parts.tsx"), /disabled=\{blockId === ""\}>/);
});
