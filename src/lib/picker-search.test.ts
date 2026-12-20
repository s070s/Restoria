import assert from "node:assert/strict";
import { test } from "node:test";
import type { SectionSpec } from "./field-spec";
import { defaultPropsFor, pickerCards } from "./field-spec-helpers";
import { specFor } from "./field-specs";
import { hasCalcom, matchesQuery, pickerCatalog, pickerCount, searchPicker, SECTION_SEARCH_WORDS, typePickerItems, type PickerGroup, type PickerItem } from "./picker-search";
import { parseContent, type Content } from "./schema";
import { BLOCK_DESCRIPTION, SECTION_CATEGORIES, SECTION_TYPES, sectionTypesFor } from "./section-types";
import { DOCTOR_EXAMPLE, loadContent } from "./test-fixtures/spec-harness";
import { foldText } from "./text-fold";

/**
 * What «Προσθήκη ενότητας…» offers and what its search finds (plan 34, DESIGN §4.5, package C1). The document is
 * the doctor example, never the working `content/content.json`, so the file passes whatever the checkout holds.
 */

const DOCTOR = loadContent(DOCTOR_EXAMPLE);

const items = (groups: readonly PickerGroup[]): PickerItem[] => groups.flatMap((group) => group.items);
const typeOf = (item: PickerItem): string => ("type" in item.entry ? item.entry.type : `$ref:${item.entry.$ref}`);
/** A card's accessible name as the browser computes it from its text: the title, then the detail. */
const nameOf = (item: PickerItem): string => [item.title, item.detail].filter(Boolean).join(" ");

test("matchesQuery: accents, case and the final sigma do not matter; every word must appear somewhere in the texts", () => {
  assert.equal(matchesQuery("", ["Χάρτης"]), true, "nothing typed matches everything");
  assert.equal(matchesQuery("   ", ["Χάρτης"]), true);
  assert.equal(matchesQuery("χαρτησ", ["Ενσωματωμένος χάρτης"]), true);
  assert.equal(matchesQuery("ΧΑΡΤΗΣ", ["Ενσωματωμένος χάρτης"]), true);
  assert.equal(matchesQuery("συχνες ερωτ", ["Κείμενο & πληροφορίες", "Συχνές ερωτήσεις", null]), true);
  assert.equal(matchesQuery("ιατρου κεντρ", ["Κεντρική εικόνα", "Κεντρική εικόνα ιατρού", "Κεντραρισμένο"]), true, "words may sit in different texts");
  assert.equal(matchesQuery("ιατρου βιντεο", ["Κεντρική εικόνα", "Κεντρική εικόνα ιατρού", "Κεντραρισμένο"]), false, "one word missing");
  assert.equal(matchesQuery("pizza", ["Χάρτης", null]), false);
});

test("the catalogue offers a document only its own vertical's section types, grouped in the categories' order", () => {
  const doc = DOCTOR;
  const catalog = pickerCatalog(doc);
  const order = SECTION_CATEGORIES.map((category) => category.id as string);
  assert.deepEqual(
    catalog.map((group) => group.id),
    order.filter((id) => catalog.some((group) => group.id === id)),
    "categories keep SECTION_CATEGORIES' order",
  );
  for (const group of catalog) {
    assert.ok(group.items.length > 0, `${group.id}: an empty category is left out`);
    assert.equal(group.label, SECTION_CATEGORIES.find((category) => category.id === group.id)?.label);
  }
  const offered = new Set(items(catalog).map(typeOf));
  const allowed = sectionTypesFor(doc.vertical).filter((info) => specFor(info.type)?.pickerRequires !== "calcom" || hasCalcom(doc));
  assert.deepEqual([...offered].sort(), allowed.map((info) => info.type).sort(), doc.vertical);
  assert.ok(offered.has("doctor-hero") && offered.has("services"));
});

test("a section type gets one card per variant option of its spec, each inserting the spec's defaults in that variant", () => {
  const doc = DOCTOR;
  const catalog = pickerCatalog(doc);
  for (const info of sectionTypesFor(doc.vertical)) {
    const cards = items(catalog).filter((item) => typeOf(item) === info.type);
    const spec = specFor(info.type);
    if (spec?.pickerRequires === "calcom" && !hasCalcom(doc)) {
      assert.equal(cards.length, 0, info.type);
      continue;
    }
    if (!spec) {
      assert.deepEqual(cards.map((card) => card.entry), [{ type: info.type, props: {} }], `${info.type}: no spec, one card with empty props`);
      continue;
    }
    const expected = pickerCards(spec);
    assert.equal(cards.length, expected.length, info.type);
    cards.forEach((card, index) => {
      const variant = expected[index].variant;
      assert.equal(card.title, info.label);
      assert.equal(card.detail, variant?.label ?? null);
      assert.equal(card.description, info.description);
      assert.deepEqual(card.schematic, expected[index].schematic);
      assert.deepEqual(card.entry, { type: info.type, props: defaultPropsFor(spec, variant?.value) }, `${info.type}/${variant?.value}`);
    });
  }
});

test("doctor-hero: a card per layout; the default layout stores no keyword, the others store theirs", () => {
  const spec = specFor("doctor-hero");
  assert.ok(spec?.variant, "doctor-hero has a variant");
  const cards = typePickerItems("doctor-hero", "Κεντρική εικόνα");
  assert.deepEqual(cards.map((card) => card.key), spec.variant.options.map((option) => `doctor-hero:${option.value}`));
  for (const [index, option] of spec.variant.options.entries()) {
    const entry = cards[index].entry;
    assert.ok("type" in entry);
    if (option.value === spec.variant.default) assert.ok(!(spec.variant.name in entry.props), "the default variant is not written");
    else assert.equal(entry.props[spec.variant.name], option.value);
    assert.ok(cards[index].schematic.length > 0, `${option.value} has a schematic`);
  }
  // Every card is a separate object: inserting one twice never shares props between two sections.
  const again = typePickerItems("doctor-hero", "Κεντρική εικόνα");
  assert.notEqual((again[0].entry as { props: object }).props, (cards[0].entry as { props: object }).props);
});

test("a type whose spec needs Cal.com is offered only when the document has a Cal.com event", () => {
  const needsCalcom: SectionSpec = { type: "cal-booking", fields: [], defaults: {}, pickerRequires: "calcom" };
  const specOf = (type: string) => (type === "cal-booking" ? needsCalcom : specFor(type));
  const withCalcom = (username: string | null, eventType: string | null): Content => ({
    ...DOCTOR,
    integrations: { ...DOCTOR.integrations, calcom: { ...DOCTOR.integrations.calcom, username, eventType } },
  });
  const types = (doc: Content) => items(pickerCatalog(doc, specOf)).map(typeOf);
  assert.equal(hasCalcom(withCalcom(null, null)), false);
  assert.equal(hasCalcom(withCalcom("dr-a", null)), false, "both parts of the event address are needed");
  assert.equal(hasCalcom(withCalcom("dr-a", "visit")), true);
  assert.ok(!types(withCalcom(null, null)).includes("cal-booking"));
  assert.ok(!types(withCalcom("dr-a", null)).includes("cal-booking"));
  assert.ok(types(withCalcom("dr-a", "visit")).includes("cal-booking"));
  // A field-less spec is one card with empty props.
  assert.deepEqual(typePickerItems("cal-booking", "Κράτηση", needsCalcom).map((card) => card.entry), [{ type: "cal-booking", props: {} }]);
});

test("the last category lists the shared blocks that are not pop-ups; a card places the block itself", () => {
  assert.ok(!pickerCatalog({ ...DOCTOR, blocks: {} }).some((group) => group.id === "blocks"), "no blocks, no category");
  const doc: Content = {
    ...DOCTOR,
    blocks: {
      cta: { type: "prose", props: { heading: { el: "Κλείστε ραντεβού", en: "" } }, hidden: false },
      popup: { type: "prose", props: {}, hidden: true },
    },
  };
  const catalog = pickerCatalog(doc);
  // The advanced builders come after it (UXF-32).
  const blocks = catalog[catalog.length - 2];
  assert.equal(blocks.id, "blocks");
  assert.equal(blocks.label, "Κοινές ενότητες");
  assert.deepEqual(blocks.items, [
    { key: "block:cta", title: "cta", detail: "Ελεύθερο κείμενο", description: BLOCK_DESCRIPTION, schematic: [], entry: { $ref: "cta", mode: "synced", props: null } },
  ]);
});

test("the search reads a card's category, type and variant together, whatever the accents or the case", () => {
  const catalog = pickerCatalog(DOCTOR);
  const found = (query: string, category: Parameters<typeof searchPicker>[2] = null) => items(searchPicker(catalog, query, category));
  assert.equal(pickerCount(searchPicker(catalog, "")), pickerCount(catalog), "nothing typed keeps every card");

  // By type label.
  assert.ok(found("χάρτης").some((item) => typeOf(item) === "map-embed"));
  assert.deepEqual(found("ΧΑΡΤΗΣ"), found("χάρτης"));
  assert.deepEqual(found("χαρτησ"), found("χάρτης"));

  // By category: every card of «Εικόνες & χάρτης» matches its category's word.
  const media = catalog.find((group) => group.id === "media");
  assert.ok(media);
  for (const item of media.items) assert.ok(found("εικόνες").includes(item), item.key);

  // By variant label, together with the type: both words must match.
  const hero = specFor("doctor-hero");
  const centered = hero?.variant?.options.find((option) => option.value === "centered");
  assert.ok(centered);
  const query = `κεντρική ${centered.label.split(" ")[0]}`;
  const narrowed = found(query);
  assert.ok(narrowed.some((item) => item.key === "doctor-hero:centered"));
  assert.ok(!narrowed.some((item) => item.key === `doctor-hero:${hero?.variant?.default}`), "the other layouts of the type are not listed");
  for (const item of narrowed) {
    const group = catalog.find((candidate) => candidate.items.includes(item));
    const haystack = foldText([group?.label, item.title, item.detail, item.description].join(" "));
    for (const word of foldText(query).split(" ")) assert.ok(haystack.includes(word), `${item.key} has «${word}»`);
  }

  // Nothing matches: no group is left, so the dialog shows its «Καμία ενότητα…» line.
  assert.deepEqual(searchPicker(catalog, "xyzzy"), []);
  assert.equal(pickerCount(searchPicker(catalog, "xyzzy")), 0);

  // A chosen category narrows the list to that category, with or without a search.
  const contact = searchPicker(catalog, "", "contact");
  assert.deepEqual(contact.map((group) => group.id), ["contact"]);
  assert.deepEqual(contact[0].items, catalog.find((group) => group.id === "contact")?.items);
  assert.deepEqual(searchPicker(catalog, "χάρτης", "contact"), []);
});

test("no two cards of the picker share an accessible name", () => {
  const doc = DOCTOR;
  const withBlocks: Content = { ...doc, blocks: { ...doc.blocks, cta: { type: "prose", props: {}, hidden: false } } };
  const all = items(pickerCatalog(withBlocks));
  const names = all.map(nameOf);
  const keys = all.map((item) => item.key);
  assert.equal(new Set(names).size, names.length, `${doc.vertical}: ${names.filter((name, index) => names.indexOf(name) !== index).join(", ")}`);
  assert.equal(new Set(keys).size, keys.length, doc.vertical);
  for (const name of names) assert.ok(name.trim().length > 0);
});

test("every section type has English search words, and common English words find it (audit 38 GAPS-05)", () => {
  for (const info of SECTION_TYPES) assert.ok(SECTION_SEARCH_WORDS[info.type], info.type);
  const doctorCatalog = pickerCatalog(DOCTOR);
  const found = (query: string) => items(searchPicker(doctorCatalog, query)).map(typeOf);
  for (const [word, type] of [["logo", "logo-strip"], ["faq", "faq"], ["map", "map-embed"], ["video", "intro-video"], ["gallery", "photo-gallery"], ["cv", "cv"], ["hero", "doctor-hero"], ["form", "contact-form"], ["freeform", "freeform"]]) {
    assert.ok(found(word).includes(type), `${word} finds ${type}`);
  }
  assert.deepEqual(found("zzzz"), []);
  assert.ok(found("layout").includes("freeform") && found("διάταξη").includes("freeform"), "«Ελεύθερη διάταξη» by both words");
});

test("«Από την αρχή» comes last and holds «Σύνθεση» then «Ελεύθερη διάταξη»; every card has its sentence (plan 62 Phase 5, UXF-32)", () => {
  const catalog = pickerCatalog(DOCTOR);
  const advanced = catalog[catalog.length - 1];
  assert.equal(advanced.id, "scratch");
  assert.equal(advanced.label, "Από την αρχή");
  assert.deepEqual([...new Set(advanced.items.map(typeOf))], ["parts", "freeform"]);
  for (const item of items(catalog)) assert.ok(item.description && item.description.endsWith("."), item.key);
  assert.ok(items(searchPicker(catalog, "καμβα")).some((item) => typeOf(item) === "freeform"), "the description is searched");
});
