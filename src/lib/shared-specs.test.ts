import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SITE_GROUP_LABELS, SITE_GROUP_OF_SOURCE } from "@/app/admin/editor-context";
import { ChoiceListField, ObjectField, ObjectListField, PlainTextField } from "@/app/admin/field-kit-lists";
import { SectionPropsEditor } from "@/app/admin/section-editors";
import { SECTION_EDITORS } from "@/lib/test-fixtures/section-editor-table";
import { FieldsEditor } from "@/app/admin/spec-editor";
import { registry } from "@/components/sections";
import { resolveLocale } from "@/lib/content-resolve";
import { editorLabels, sectionPropLabels } from "@/lib/editor-labels.el";
import type { ChoiceOption, FieldSpec, SectionSpec } from "@/lib/field-spec";
import {
  defaultPropsFor,
  fieldsForVertical,
  inlineTextFields,
  isFieldless,
  listAdd,
  listAddMany,
  listUpdate,
  mediaFields,
  missingAltRows,
  toggleChoice,
} from "@/lib/field-spec-helpers";
import { FIELD_SPECS, specFor, specLabelMap } from "@/lib/field-specs";
import { UNTITLED_GROUP_NOTE } from "@/lib/field-specs/site";
import { GALLERY_ASPECTS, resolveGalleryAspect } from "@/lib/photo-gallery";
import { PRESENCE_KEYS_BY_VERTICAL, PRESENCE_PLATFORMS } from "@/lib/presence-platforms";
import { parseContent, type Content } from "@/lib/schema";
import { SECTION_PROPS } from "@/lib/test-fixtures/section-editors";
import { editorHtml as html, fixedReaders as readersOf, widgetAt, widgetPaths, type Element } from "@/lib/test-fixtures/spec-harness";
import type { Locale } from "@/lib/types";
import el from "@/messages/el.json";
import en from "@/messages/en.json";

/*
 * The field specs of the shared sections (plan 34, DESIGN §7.2 C4): photo-gallery, reviews-strip, presence-links
 * and map-embed (`field-specs/media.ts`), newsletter, legal and cal-booking (`field-specs/text.ts`). The rules
 * every spec obeys — labels, well-formedness, editor/registry parity, picker cards that render — are checked
 * for all types in `field-specs.test.ts` and `section-editors.test.ts`; this file holds what is particular to
 * these seven: what each form writes is what its registry entry draws, and cal-booking has a note, not a form.
 */

const FORM_TYPES = ["photo-gallery", "reviews-strip", "presence-links", "map-embed", "newsletter", "legal"] as const;

type Bag = Record<string, unknown>;

const HERE = fileURLToPath(new URL(".", import.meta.url));
const load = (...parts: string[]): Content => parseContent(JSON.parse(readFileSync(join(...parts), "utf8")));
/** The doctor example, and the frozen coverage document (never the working-tree `content.json`). */
const DOCTOR = load(process.cwd(), "content", "examples", "doctor.content.json");
const COVERAGE = load(HERE, "test-fixtures", "golden", "coverage.content.json");
const READERS = readersOf(DOCTOR);

const noop = () => {};

/** The form of `type` for a bag: what it shows (field names, in order), its widgets, and what they wrote back. */
function form(type: string, props: Bag) {
  const written: Bag[] = [];
  const prefix = `sections.${type}.`;
  const tree = SECTION_EDITORS[type]({ props, onChange: (next) => written.push(next) });
  const at = (name: string) => {
    const widget = widgetAt(tree, prefix + name);
    assert.ok(widget, `the ${type} form has no ${name} field`);
    return widget;
  };
  return {
    written,
    fields: widgetPaths(tree).map((path) => path.slice(prefix.length)),
    at,
    write: (name: string, value: unknown) => (at(name).props.onChange as (next: unknown) => void)(value),
  };
}

/** The props the registry entry of `type` hands its component for a stored bag (locale-resolved, as the page does). */
function drawn(type: string, bag: Bag, locale: Locale = "el"): Bag {
  return (registry[type]({ props: resolveLocale(bag, locale), locale, as: "h2", readers: READERS }) as Element).props;
}

function fieldOf<K extends FieldSpec["kind"]>(spec: SectionSpec, name: string, kind: K): Extract<FieldSpec, { kind: K }> {
  const field = spec.fields.find((candidate) => candidate.name === name);
  assert.ok(field, `${spec.type} has no ${name} field`);
  assert.equal(field.kind, kind, `${spec.type}.${name}`);
  return field as Extract<FieldSpec, { kind: K }>;
}

const names = (fields: readonly FieldSpec[]) => fields.map((field) => field.name);

/** Every stored section of `types` in a document: its pages', its blocks' and its unplaced ones. */
function storedSections(content: Content, types: readonly string[]): Array<{ where: string; type: string; props: Bag }> {
  const out: Array<{ where: string; type: string; props: Bag }> = [];
  const visit = (where: string, entry: unknown) => {
    const section = entry as { type?: unknown; props?: unknown };
    if (typeof section.type !== "string" || !types.includes(section.type)) return;
    out.push({ where, type: section.type, props: (section.props ?? {}) as Bag });
  };
  for (const page of content.pages) page.sections.forEach((entry, index) => visit(`${page.slug}[${index}]`, entry));
  for (const [id, block] of Object.entries(content.blocks)) visit(`block ${id}`, block);
  content.unassigned.forEach((entry, index) => visit(`unassigned[${index}]`, entry));
  return out;
}

const stored = (content: Content, type: string): Bag => {
  const found = storedSections(content, [type])[0];
  assert.ok(found, `the document has no ${type} section`);
  return found.props;
};

// --- every type ------------------------------------------------------------------------------------

test("each shared section has a form drawn from its spec; cal-booking has a spec and no form", () => {
  for (const type of FORM_TYPES) {
    assert.ok(Object.hasOwn(FIELD_SPECS, type), `${type} has no spec`);
    assert.ok(Object.hasOwn(SECTION_EDITORS, type), `${type} has no form`);
    assert.ok(form(type, {}).fields.length > 0, `${type} draws nothing for a new section`);
  }
  assert.ok(Object.hasOwn(FIELD_SPECS, "cal-booking"));
  assert.ok(!Object.hasOwn(SECTION_EDITORS, "cal-booking"));
});

test("the form of every stored section of these types mounts on the server, under Greek labels, with no raw JSON", () => {
  let mounted = 0;
  for (const content of [DOCTOR, COVERAGE]) {
    for (const { where, type, props } of storedSections(content, FORM_TYPES)) {
      const out = html(createElement(SectionPropsEditor, { type, props, onChange: noop }));
      assert.ok(out.includes('class="field-group spec-editor"'), `${where}: ${type} fell back to the generic form`);
      assert.ok(!out.includes("sections." + type), `${where}: a widget of ${type} shows its path instead of a label`);
      assert.doesNotMatch(out, /(?:<textarea[^>]*>|\svalue=")\s*(?:\[|\{&quot;|\[object )/, `${where}: ${type} shows a value as JSON`);
      mounted += 1;
    }
  }
  assert.ok(mounted >= FORM_TYPES.length, "the documents hold at least one section of each type");
  const seen = new Set([DOCTOR, COVERAGE].flatMap((content) => storedSections(content, FORM_TYPES).map((s) => s.type)));
  assert.deepEqual([...seen].sort(), [...FORM_TYPES].sort());
});

test("the specs label every path the legacy label map labelled for these types, so dropping that map loses no label", () => {
  const declared = specLabelMap(FIELD_SPECS);
  for (const type of FORM_TYPES) {
    for (const [path, label] of Object.entries(sectionPropLabels[type])) {
      assert.deepEqual(declared[type][path], label, `${type}.${path} is labelled by the legacy map, not by the spec`);
    }
  }
});

test("a new section of these types starts with neutral wording, and its heading is on the page in both languages", () => {
  for (const type of [...FORM_TYPES, "cal-booking"]) {
    assert.doesNotMatch(
      JSON.stringify(FIELD_SPECS[type].defaults),
      /ασθεν|ιατρ|γιατρ|πελάτ|παραγγελ|ραντεβ|τραπέζι|patient|doctor|clinic|customer|guest|\border\b|\btable\b/i,
      `${type}: these types start with wording that fits any business`,
    );
  }
  const catalogues = { el, en } as const;
  for (const content of [COVERAGE, DOCTOR]) {
    const readers = readersOf(content);
    for (const type of ["photo-gallery", "newsletter", "legal"]) {
      const props = defaultPropsFor(FIELD_SPECS[type]);
      for (const locale of ["el", "en"] as const) {
        // NextIntlClientProvider types `children` as required; react/no-children-prop forbids it in a props literal.
        const intl = { locale, messages: catalogues[locale], timeZone: "Europe/Athens" } as unknown as ComponentProps<typeof NextIntlClientProvider>;
        const out = renderToStaticMarkup(
          createElement(NextIntlClientProvider, intl, registry[type]({ props: resolveLocale(props, locale), locale, as: "h2", readers })),
        );
        const title = (props.title as Record<Locale, string>)[locale];
        assert.ok(out.includes(`>${title}</h2>`), `${content.vertical} ${type} ${locale}: ${out}`);
      }
    }
  }
});

// --- where the data lives ----------------------------------------------------------------------------

test("the sections that show the site's own data say so, and name the group «Επεξεργασία στοιχείων» opens", () => {
  const sources: Record<string, string | undefined> = {
    "photo-gallery": undefined,
    "reviews-strip": "rating",
    "presence-links": "presence",
    "map-embed": "contact",
    newsletter: undefined,
    legal: undefined,
    "cal-booking": "contact",
  };
  for (const [type, source] of Object.entries(sources)) {
    const data = FIELD_SPECS[type].data;
    assert.equal(data?.source, source, type);
    if (!data) continue;
    assert.match(data.note, /\p{Script=Greek}/u, type);
    assert.match(data.note, /[.;]$/, `${type}: the note is a full sentence`);
    // A note that points into the Ιστότοπος tab names the very group its source opens.
    for (const [, group] of data.note.matchAll(/«Ρυθμίσεις ιστότοπου → ([^»]+)»/g)) {
      assert.equal(group, SITE_GROUP_LABELS[SITE_GROUP_OF_SOURCE[data.source]], type);
    }
  }
  // DESIGN §4.7's sentence for the map, word for word.
  assert.equal(FIELD_SPECS["map-embed"].data?.note, "Ο χάρτης παίρνει τη διεύθυνση από «Ρυθμίσεις ιστότοπου → Επικοινωνία & ωράριο».");
});

test("a sentence that sends the owner to the site's data names the form that holds it, and «ομάδα» means one thing in it", () => {
  // Review round 4 of wave C. «Πηγές κριτικών» said the platform addresses are «στα στοιχεία του ιστότοπου»; the
  // form under that very heading in the reviews section's settings is the rating's, which has none.
  const sources = FIELD_SPECS["reviews-strip"].fields.find((field) => field.name === "reviewSources");
  assert.equal(FIELD_SPECS["reviews-strip"].data?.source, "rating");
  assert.ok(sources?.description?.includes(`στις «Ρυθμίσεις ιστότοπου», στην κάρτα «${SITE_GROUP_LABELS.presence}»`), sources?.description);
  assert.doesNotMatch(sources?.description ?? "", /στα στοιχεία του ιστότοπου/);
  // «Ονόματα πλατφορμών» may say it: there the form below is the presence links'.
  assert.equal(FIELD_SPECS["presence-links"].data?.source, "presence");
  assert.match(FIELD_SPECS["presence-links"].fields.find((field) => field.name === "labels")?.description ?? "", /στα στοιχεία του ιστότοπου/);

  // A sentence about a menu group («ομάδα μενού») does not call a part of the Ιστότοπος tab «ομάδα» as well.
  for (const sentence of [UNTITLED_GROUP_NOTE, editorLabels["pages.nav.group"].description ?? "", editorLabels["site.header.groups"].description ?? ""]) {
    assert.match(sentence, /ομάδ/i, "about menu groups");
    assert.doesNotMatch(sentence, /στην ομάδα «/, sentence);
  }
  for (const sentence of [UNTITLED_GROUP_NOTE, editorLabels["pages.nav.group"].description ?? ""]) {
    assert.ok(sentence.includes(`από «Ρυθμίσεις ιστότοπου → ${SITE_GROUP_LABELS.chrome}»`), sentence);
  }
});

// --- cal-booking -------------------------------------------------------------------------------------

test("cal-booking: a field-less spec with a note, offered only with Cal.com; no typed editor, no fixture entry, and its settings are the note", () => {
  const spec = specFor("cal-booking");
  assert.ok(spec);
  assert.ok(isFieldless(spec));
  assert.deepEqual([spec.fields, spec.defaults, spec.variant], [[], {}, undefined]);
  assert.equal(spec.pickerRequires, "calcom");
  assert.deepEqual(
    Object.values(FIELD_SPECS).filter((other) => other.pickerRequires !== undefined).map((other) => other.type),
    ["cal-booking"],
    "only the booking widget waits for an integration",
  );
  assert.ok(!Object.hasOwn(SECTION_EDITORS, "cal-booking"), "a form needs at least one widget");
  assert.ok(!Object.hasOwn(SECTION_PROPS, "cal-booking"), "the fixture lists typed editors only");

  // Nothing to edit because the registry entry reads nothing from the section's props.
  const reads: string[] = [];
  const props = new Proxy<Bag>({}, { get: (_target, key) => (typeof key === "string" ? (reads.push(key), undefined) : undefined) });
  registry["cal-booking"]({ props, locale: "el", as: "h2", readers: readersOf(COVERAGE) });
  assert.deepEqual(reads, []);

  assert.ok(spec.data);
  assert.match(spec.data.note, /Cal\.com/);
  const settings = html(createElement(SectionPropsEditor, { type: "cal-booking", props: {}, onChange: noop }));
  assert.equal(settings, `<p class="field-desc">${spec.data.note.replace(/&/g, "&amp;")}</p>`);
  // Stored props change nothing: there is still no field, and never the generic key/value form.
  assert.equal(html(createElement(SectionPropsEditor, { type: "cal-booking", props: { stray: [1] }, onChange: noop })), settings);
});

// --- photo-gallery -----------------------------------------------------------------------------------

test("photo-gallery: the photos are a list with the multi-image picker, and what the form writes is what the gallery draws", () => {
  const spec = FIELD_SPECS["photo-gallery"];
  const photos = fieldOf(spec, "photos", "list");
  assert.equal(photos.bulkMedia, "photo");
  assert.equal(photos.max, undefined, "a gallery has no fixed size");
  assert.deepEqual(names(photos.fields), ["photo", "alt", "caption"]);
  assert.deepEqual(mediaFields(spec), ["photos.photo"], "a photo clicked in the preview opens its row");
  // The mosaic's button text (RS-UI-S19) is a one-line text too: clicked in the preview, it is edited there.
  assert.deepEqual(inlineTextFields(spec), ["kicker", "title", "intro", "linkLabel"]);
  assert.equal(form("photo-gallery", {}).at("photos").type, ObjectListField);

  // «Πολλές εικόνες…» appends one row per picked image: a copy of `newItem` with the image filled in.
  const [first, second] = ["content/media/gallery/placeholder-1.svg", "content/media/gallery/placeholder-2.svg"];
  const picked = [first, second].map((path) => ({ ...structuredClone(photos.newItem), [photos.bulkMedia as string]: path }));
  const editor = form("photo-gallery", { kicker: { el: "Το ιατρείο", en: "The practice" } });
  editor.write("photos", listAddMany([], picked));
  assert.deepEqual(editor.written, [{ kicker: { el: "Το ιατρείο", en: "The practice" }, photos: picked }]);
  assert.deepEqual(missingAltRows(photos, picked), [0, 1], "both still need a description");

  // Describe the first, leave a row without an image at the end: only the undescribed image is marked.
  const described = listUpdate(picked, 0, { ...picked[0], alt: { el: "Η είσοδος", en: "The entrance" }, caption: { el: "Ισόγειο", en: "Ground floor" } });
  const rows = listAdd(described, structuredClone(photos.newItem));
  assert.deepEqual(missingAltRows(photos, rows), [1]);

  const gallery = drawn("photo-gallery", { photos: rows, aspect: "landscape" });
  assert.deepEqual(
    (gallery.photos as Array<{ path: string; alt: string; caption: string | null }>).map((photo) => [photo.path, photo.alt, photo.caption]),
    [
      [first, "Η είσοδος", "Ισόγειο"],
      [second, "", null],
    ],
    "the row without an image is not drawn",
  );
  assert.equal(gallery.aspect, "landscape");
});

test("photo-gallery: the shape offers exactly the keywords the gallery knows and shows the default for a missing or unknown one", () => {
  const shape = (props: Bag) => form("photo-gallery", props).at("aspect").props;
  const options = shape({}).options as ChoiceOption[];
  assert.deepEqual(options.map((option) => option.value), [...GALLERY_ASPECTS]);
  for (const option of options) assert.equal(resolveGalleryAspect(option.value), option.value, "a shape the gallery would not honour");
  for (const value of [undefined, null, "wide", "Landscape", 1]) {
    assert.equal(shape(value === undefined ? {} : { aspect: value }).value, resolveGalleryAspect(value), String(value));
    assert.equal(drawn("photo-gallery", { aspect: value }).aspect, resolveGalleryAspect(value), String(value));
  }
  assert.equal(shape({ aspect: "landscape" }).value, "landscape");
});

test("photo-gallery: the example's gallery mounts as titled rows; a photo without a description is marked, a described one is not", () => {
  const props = stored(DOCTOR, "photo-gallery");
  const rows = props.photos as Bag[];
  assert.ok(rows.length >= 2);
  const out = html(createElement(SectionPropsEditor, { type: "photo-gallery", props, onChange: noop }));
  assert.equal([...out.matchAll(/data-item-index="\d+"/g)].length, rows.length);
  assert.ok(out.includes(">Φωτογραφία 1<") && out.includes("Προσθήκη: φωτογραφία") && out.includes("Πολλές εικόνες…"));
  assert.ok(!out.includes('data-missing-alt="true"'), "every example photo is described");
  assert.ok(out.includes("<legend>Περιεχόμενο</legend>") && out.includes("<legend>Εμφάνιση</legend>"), "the shape sits under «Εμφάνιση»");

  const undescribed = { ...props, photos: [{ ...rows[0], alt: { el: " ", en: "Entrance" } }, ...rows.slice(1)] };
  const marked = html(createElement(SectionPropsEditor, { type: "photo-gallery", props: undescribed, onChange: noop }));
  assert.equal([...marked.matchAll(/data-missing-alt="true"/g)].length, 1, "the Greek description is the one that counts");
  assert.ok(marked.includes("Η φωτογραφία δεν έχει περιγραφή για άτομα με προβλήματα όρασης."));
});

// --- reviews-strip -----------------------------------------------------------------------------------

test("reviews-strip: the review sources are a checklist of the site's platforms, written in the order the links appear", () => {
  const sources = form("reviews-strip", stored(DOCTOR, "reviews-strip")).at("reviewSources");
  assert.equal(sources.type, ChoiceListField);
  const options = sources.props.options as ChoiceOption[];
  assert.deepEqual(options.map((option) => option.value).sort(), Object.keys(DOCTOR.presence).sort(), "one per presence key");
  assert.deepEqual(options.slice(0, 2).map((option) => option.value), ["google", "doctoranytime"], "the example's order");

  // The example's stored order is the checklist's own, so unticking and re-ticking a platform changes nothing.
  const chosen = sources.props.value as string[];
  assert.deepEqual(chosen, ["google", "doctoranytime"]);
  assert.deepEqual(toggleChoice(options, toggleChoice(options, chosen, "google", false), "google", true), chosen);
  assert.deepEqual(drawn("reviews-strip", { reviewSources: toggleChoice(options, chosen, "vrisko", true) }).reviewSources, ["google", "doctoranytime", "vrisko"]);
  // Nothing ticked is an empty list, which keeps the link to the site's own reviews page.
  assert.deepEqual(form("reviews-strip", {}).at("reviewSources").props.value, []);
  assert.deepEqual(drawn("reviews-strip", { reviewSources: [] }).reviewSources, []);
});

test("reviews-strip: the count shows the number the strip uses, and a cleared field gives the default back", () => {
  const editor = form("reviews-strip", { limit: 6, rhythm: "compact" });
  const limit = editor.at("limit").props;
  assert.deepEqual([limit.value, limit.min, limit.max], [6, 0, 30]);
  assert.equal((limit.resolve as (value: number | undefined) => number)(undefined), 3, "the strip's own default");
  editor.write("limit", 0);
  editor.write("limit", undefined);
  assert.deepEqual(editor.written, [{ limit: 0, rhythm: "compact" }, { rhythm: "compact" }]);
  assert.equal(drawn("reviews-strip", editor.written[0]).limit, 0, "0 leaves the average alone");
  assert.equal(drawn("reviews-strip", editor.written[1]).limit, undefined, "no key: the strip's default");
});

test("reviews-strip: the spacing offers the two the strip knows; the templates are edited in the form, not on the canvas", () => {
  const spec = FIELD_SPECS["reviews-strip"];
  const spacing = (props: Bag) => form("reviews-strip", props).at("rhythm").props;
  const options = spacing({}).options as ChoiceOption[];
  assert.deepEqual(options.map((option) => option.value), ["classic", "compact"]);
  for (const option of options) assert.equal(drawn("reviews-strip", { rhythm: option.value }).rhythm, option.value);
  for (const value of [undefined, null, "loose", "Compact"]) {
    assert.equal(spacing(value === undefined ? {} : { rhythm: value }).value, drawn("reviews-strip", { rhythm: value }).rhythm, String(value));
  }
  assert.equal(fieldOf(spec, "rhythm", "choice").group, "style");

  // `basedOn`, `note` (plan 36: `{doctorAnytime}`, `{google}`) and `allOn` hold placeholders, so the text on the page is never the text stored.
  // `linksTitle` (DRK1113) is printed as written, so it is edited in place like `cta`.
  assert.deepEqual(inlineTextFields(spec), ["kicker", "title", "linksTitle", "cta"]);
  const example = stored(DOCTOR, "reviews-strip");
  const strip = drawn("reviews-strip", example);
  assert.deepEqual(
    [strip.kicker, strip.title, strip.basedOn, strip.note, strip.allOn, strip.limit, strip.rhythm],
    ["Κριτικές", "Τι λένε οι ασθενείς μας", "με βάση {count} κριτικές", "Βαθμολογία και κριτικές από το DoctorAnytime", "Όλες οι κριτικές στο {platform}", 6, "compact"],
  );
  const editor = form("reviews-strip", example);
  assert.deepEqual(editor.at("basedOn").props.value, example.basedOn);
  editor.write("cta", { el: "Όλες οι κριτικές", en: "All reviews" });
  assert.equal(drawn("reviews-strip", editor.written[0]).cta, "Όλες οι κριτικές");
  assert.equal(drawn("reviews-strip", editor.written[0], "en").cta, "All reviews");
});

// --- presence-links ----------------------------------------------------------------------------------

test("presence-links: one label per platform inside «Ονόματα πλατφορμών», and what the form writes is what the links read", () => {
  const spec = FIELD_SPECS["presence-links"];
  const labels = fieldOf(spec, "labels", "object");
  assert.deepEqual(names(labels.fields).sort(), Object.keys(DOCTOR.presence).sort(), "one per presence key");
  assert.deepEqual(inlineTextFields(spec), ["title"]);

  const example = stored(DOCTOR, "presence-links");
  const editor = form("presence-links", example);
  assert.deepEqual(editor.fields, ["style", "title", "labels", "rhythm"]); // D3 adds the `style` variant first
  assert.equal(editor.at("labels").type, ObjectField);

  // The object draws its sub-fields with the spec editor's own field loop, under `sections.presence-links.labels.*`.
  const written: Bag[] = [];
  const prefix = "sections.presence-links.labels";
  const inner = FieldsEditor({ fields: labels.fields, value: example.labels as Bag, onChange: (next) => written.push(next), pathPrefix: prefix });
  for (const path of widgetPaths(inner)) assert.match(editorLabels[path]?.label ?? "", /^Όνομα \S/u, path);
  assert.deepEqual(widgetAt(inner, `${prefix}.google`)?.props.value, { el: "Κριτικές Google", en: "Google Reviews" });
  (widgetAt(inner, `${prefix}.doctoranytime`)?.props.onChange as (next: unknown) => void)({ el: "Προφίλ στο DoctorAnytime", en: "DoctorAnytime profile" });
  assert.deepEqual(written, [{ ...(example.labels as Bag), doctoranytime: { el: "Προφίλ στο DoctorAnytime", en: "DoctorAnytime profile" } }]);

  editor.write("labels", written[0]);
  const links = drawn("presence-links", editor.written[0]);
  assert.deepEqual(links.labels, { google: "Κριτικές Google", doctoranytime: "Προφίλ στο DoctorAnytime" });
  assert.deepEqual([links.title, links.rhythm], ["Βρείτε μας σε", "compact"]);
  assert.deepEqual(drawn("presence-links", editor.written[0], "en").labels, { google: "Google Reviews", doctoranytime: "DoctorAnytime profile" });

  const out = html(createElement(SectionPropsEditor, { type: "presence-links", props: example, onChange: noop }));
  for (const field of labels.fields) assert.ok(out.includes(String(field.label)), `${field.name} is drawn`);
  assert.match(out, /<fieldset class="field object-field"[^>]*><legend class="field-label">Ονόματα πλατφορμών<\/legend>/);
});

// --- map-embed ---------------------------------------------------------------------------------------

test("map-embed: the consent switch shows what the map does — on unless a literal false is stored — and the address is a plain link field", () => {
  for (const bag of [{}, { requireConsent: true }, { requireConsent: false }, { requireConsent: "false" }, { requireConsent: 0 }, { requireConsent: null }]) {
    assert.equal(form("map-embed", bag).at("requireConsent").props.value, drawn("map-embed", bag).requireConsent, JSON.stringify(bag));
  }
  const editor = form("map-embed", { embedUrl: "https://maps.google.com/maps?q=x&output=embed" });
  assert.deepEqual(editor.fields, ["embedUrl", "requireConsent", "height"]); // D3 adds the `height` choice (style group)
  editor.write("requireConsent", false);
  assert.equal(drawn("map-embed", editor.written[0]).requireConsent, false);

  const address = editor.at("embedUrl");
  assert.equal(address.type, PlainTextField);
  assert.deepEqual([address.props.value, address.props.input], ["https://maps.google.com/maps?q=x&output=embed", "url"]);
  editor.write("embedUrl", "");
  assert.deepEqual(editor.written[1], { embedUrl: "" });
  assert.equal(drawn("map-embed", { embedUrl: "https://www.google.com/maps/embed?pb=1" }).embedUrl, "https://www.google.com/maps/embed?pb=1", "one address for both languages");
  assert.deepEqual(inlineTextFields(FIELD_SPECS["map-embed"]), [], "a map has no text to edit on the canvas");
});

// --- newsletter ---------------------------------------------------------------------------------------

test("newsletter: the old `heading` is drawn only while stored; writing «Τίτλος» keeps it in the bag and takes over on the page", () => {
  assert.deepEqual(form("newsletter", {}).fields, ["style", "title", "consentText", "successMessage"]);
  const legacy = { heading: { el: "Παλιός τίτλος", en: "Old title" } };
  const editor = form("newsletter", legacy);
  assert.deepEqual(editor.fields, ["style", "title", "heading", "consentText", "successMessage"]);
  assert.deepEqual(editor.at("heading").props.value, legacy.heading);
  assert.equal(drawn("newsletter", legacy).title, "Παλιός τίτλος", "still read while there is no title");

  editor.write("title", { el: "Νέος τίτλος", en: "New title" });
  assert.deepEqual(editor.written, [{ ...legacy, title: { el: "Νέος τίτλος", en: "New title" } }], "hidden or not, nothing is deleted");
  assert.equal(drawn("newsletter", editor.written[0]).title, "Νέος τίτλος");
  assert.equal(drawn("newsletter", editor.written[0], "en").title, "New title");

  // The consent line and the success message reach the form as written.
  const copy = { consentText: { el: "Συμφωνώ να λαμβάνω ενημερώσεις.", en: "I agree to receive updates." }, successMessage: { el: "Ευχαριστούμε.", en: "Thank you." } };
  assert.deepEqual([drawn("newsletter", copy).consentText, drawn("newsletter", copy).successMessage], ["Συμφωνώ να λαμβάνω ενημερώσεις.", "Ευχαριστούμε."]);
  // The success message is never on the page, so the canvas has nothing to mark for it.
  assert.deepEqual(inlineTextFields(FIELD_SPECS.newsletter), ["title", "heading", "consentText"]);
  // Every stored newsletter of the coverage document (title, legacy heading, bare) keeps the heading it renders today.
  assert.deepEqual(
    storedSections(COVERAGE, ["newsletter"]).map(({ props }) => drawn("newsletter", props).title),
    ["Ενημερωτικό δελτίο", "Παλιός τίτλος (heading)", undefined],
  );
});

// --- legal ---------------------------------------------------------------------------------------------

test("legal: the clauses are a list of titled paragraphs, and what the form writes is what the page draws", () => {
  const spec = FIELD_SPECS.legal;
  const clauses = fieldOf(spec, "sections", "list");
  assert.deepEqual(names(clauses.fields), ["h", "p"]);
  assert.deepEqual(clauses.fields.map((field) => field.kind === "text" && field.localized && (field.multiline ?? false)), [false, true]);
  assert.equal(clauses.bulkMedia, undefined);
  assert.deepEqual(inlineTextFields(spec), ["title", "lastUpdated"]);

  const privacy = stored(DOCTOR, "legal");
  const stored_ = privacy.sections as Bag[];
  const editor = form("legal", privacy);
  assert.deepEqual(editor.fields, ["title", "lastUpdated", "sections"]);
  const edited = listUpdate(listAdd(stored_, structuredClone(clauses.newItem)), 0, { ...stored_[0], h: { el: "Ποιοι είμαστε εμείς", en: "Who we are" } });
  editor.write("sections", edited);
  const page = drawn("legal", editor.written[0]);
  assert.equal(page.title, "Πολιτική απορρήτου");
  const drawnClauses = page.sections as Array<{ h: string; p: string }>;
  assert.equal(drawnClauses.length, stored_.length + 1);
  assert.equal(drawnClauses[0].h, "Ποιοι είμαστε εμείς");
  assert.equal(drawnClauses[0].p, (stored_[0].p as Record<Locale, string>).el);
  assert.deepEqual(drawnClauses.at(-1), { h: "", p: "" }, "a new clause starts empty");

  const out = html(createElement(SectionPropsEditor, { type: "legal", props: privacy, onChange: noop }));
  assert.equal([...out.matchAll(/data-item-index="\d+"/g)].length, stored_.length);
  assert.ok(out.includes(">Παράγραφος 1<") && out.includes("Προσθήκη: παράγραφος"));
  assert.ok(!out.includes("Πολλές εικόνες…"), "no images in a legal text");
  assert.ok(out.includes('value="Ποιοι είμαστε"'), "the stored clause heading is in its own input");
});

// --- the platforms of another vertical ----------------------------------------------------------------

test("a clinic's forms offer the clinic's platforms, and a field marked for another vertical shows only once stored", () => {
  // Review round 2 of wave C: the presence-links «Ονόματα πλατφορμών» and the reviews strip's «Πηγές κριτικών» listed
  // every platform on every site. The Ιστότοπος tab's own «Διαδίκτυο» already showed a vertical's.
  const labels = specFor("presence-links")?.fields.find((field) => field.name === "labels");
  const sources = specFor("reviews-strip")?.fields.find((field) => field.name === "reviewSources");
  assert.ok(labels?.kind === "object" && sources?.kind === "choice-list");
  const namesOf = (fields: readonly FieldSpec[], vertical: string | undefined, bag: Bag = {}) => {
    const field = fieldsForVertical(fields, vertical, bag).find((candidate) => candidate.name === "labels");
    assert.ok(field?.kind === "object");
    return field.fields.map((sub) => sub.name);
  };
  const ticksOf = (vertical: string | undefined, bag: Bag = {}) => {
    const field = fieldsForVertical(specFor("reviews-strip")?.fields ?? [], vertical, bag).find((candidate) => candidate.name === "reviewSources");
    assert.ok(field?.kind === "choice-list");
    return field.options.map((option) => option.value);
  };
  const presence = specFor("presence-links")?.fields ?? [];

  const own = new Set<string>(PRESENCE_KEYS_BY_VERTICAL.doctor);
  // Exactly the clinic's platforms, in the forms' usual order.
  assert.deepEqual(namesOf(presence, "doctor"), PRESENCE_PLATFORMS.filter((key) => own.has(key)));
  assert.deepEqual([...ticksOf("doctor")].sort(), [...own].sort());
  assert.deepEqual(ticksOf("doctor"), sources.options.map((option) => option.value).filter((value) => own.has(value)), "the checklist keeps its order");

  // No vertical known (a caller outside a document), or nothing marked: every field, and the very same array.
  assert.equal(fieldsForVertical(presence, undefined, {}), presence);
  assert.deepEqual(namesOf(presence, undefined), [...PRESENCE_PLATFORMS]);
  const prose = specFor("prose")?.fields ?? [];
  assert.equal(fieldsForVertical(prose, "doctor", {}), prose, "a spec with nothing marked is not copied");
  // A field that is itself marked is left out whole on a document of another vertical, unless stored there, so
  // it can be read and cleared. Only the doctor vertical exists today: "dentist" stands in for another one.
  const marked: FieldSpec[] = [{ name: "a", kind: "text", localized: false, verticals: ["doctor"] }, { name: "b", kind: "toggle", default: false }];
  assert.deepEqual(fieldsForVertical(marked, "dentist", {}).map((field) => field.name), ["b"]);
  assert.deepEqual(fieldsForVertical(marked, "dentist", { a: "x" }).map((field) => field.name), ["a", "b"]);
  assert.deepEqual(fieldsForVertical(marked, "dentist", { a: " " }).map((field) => field.name), ["b"], "an emptied value is nothing stored");
  assert.equal(fieldsForVertical(marked, "doctor", {}), marked);
});

test("the section settings are drawn for the document's vertical: a clinic's form names the clinic's platforms", () => {
  const formOf = (type: string, vertical?: "doctor", props: Bag = {}) => html(createElement(SectionPropsEditor, { type, props, onChange: noop, vertical }));
  const clinic = formOf("presence-links", "doctor");
  for (const name of ["Όνομα DoctorAnytime", "Όνομα Google", "Όνομα Vrisko"]) assert.ok(clinic.includes(name), name);

  const strip = formOf("reviews-strip", "doctor");
  assert.ok(strip.includes("DoctorAnytime (προφίλ)"));
  // Both places that draw a section's fields hand the vertical over.
  const source = (file: string) => readFileSync(join(process.cwd(), file), "utf8");
  assert.match(source("src/app/admin/tab-pages.tsx"), /<SectionPropsEditor [^>]*vertical=\{content\.vertical\}/);
  assert.match(source("src/app/admin/blocks-library.tsx"), /vertical=\{vertical\}/);
  assert.match(source("src/app/admin/tab-blocks.tsx"), /vertical=\{content\.vertical\}/);
});
