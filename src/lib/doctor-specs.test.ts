import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createElement, type ReactElement } from "react";
import { SITE_GROUP_LABELS, SITE_GROUP_OF_SOURCE } from "@/app/admin/editor-context";
import { SectionPropsEditor } from "@/app/admin/section-editors";
import { SECTION_EDITORS } from "@/lib/test-fixtures/section-editor-table";
import { registry } from "@/components/sections";
import { resolveLocale } from "@/lib/content-resolve";
import { CV_GROUPS, CV_HIDEABLE } from "@/lib/cv-groups";
import { CV_COLLAPSE_AFTER } from "@/lib/cv-layout";
import { editorLabels, sectionPropLabels } from "@/lib/editor-labels.el";
import type { DataSource, FieldSpec, SectionSpec } from "@/lib/field-spec";
import { asBag, defaultPropsFor, inlineTextFields, listRows, mediaFields, pickerCards, walkFields } from "@/lib/field-spec-helpers";
import { FIELD_SPECS } from "@/lib/field-specs";
import { mapVideoPosters, mapVideoSources, videoAspectRatio } from "@/lib/intro-video";
import { parseContent } from "@/lib/schema";
import { sectionTypesFor } from "@/lib/section-types";
import { editorHtml, fixedReaders, siteHtml as render, widgetAt } from "@/lib/test-fixtures/spec-harness";
import type { Locale } from "@/lib/types";

/*
 * The doctor sections' field specs (plan 34, DESIGN §7.2 C3): services and intro-video (people group), cv,
 * credentials, expertise and insurance (practice group). `section-editors.test.ts` holds each editor to what
 * its registry entry reads and `field-specs.test.ts` walks every spec; this file pins what is particular to
 * these six — where their data lives, the wording a new section starts with, and what they draw on the
 * doctor example.
 */

/** The two sentences the kicker's and the title's hints say where a title can fall back to the kicker (written out in each spec). */
const KICKER_BECOMES_TITLE = "Αν ο τίτλος μείνει κενός, αυτή γίνεται ο τίτλος.";
const TITLE_FALLS_BACK_TO_KICKER = "Αν μείνει κενός, στη θέση του εμφανίζεται ο υπέρτιτλος, σε μέγεθος τίτλου.";

/** The section's data source (`spec.data.source`), or `null` for a section whose content is all in its props. */
const DOCTOR_SPECS = {
  services: "services",
  "intro-video": null,
  cv: "cv",
  credentials: "credentials",
  expertise: "expertise",
  insurance: "insurance",
} as const satisfies Record<string, DataSource | null>;

type DoctorType = keyof typeof DOCTOR_SPECS;
const TYPES = Object.keys(DOCTOR_SPECS) as DoctorType[];

const HERE = fileURLToPath(new URL(".", import.meta.url));
const LOCALES = ["el", "en"] as const;

function readDocument(...path: string[]) {
  return parseContent(JSON.parse(readFileSync(join(HERE, ...path), "utf8")));
}

/** The doctor example, and the frozen coverage document (the example plus an `intro-video` section). */
const EXAMPLE = readDocument("..", "..", "content", "examples", "doctor.content.json");
const COVERAGE = readDocument("test-fixtures", "golden", "coverage.content.json");
const readers = fixedReaders(EXAMPLE);

/** `type` drawn from a props bag on the doctor example. */
function draw(type: DoctorType, props: Record<string, unknown>, locale: Locale, as: "h1" | "h2" = "h2"): string {
  const errors: string[] = [];
  const html = render(registry[type]({ props: resolveLocale(props, locale), locale, as, readers }), locale, errors);
  assert.deepEqual(errors, [], `${type} ${locale}: a missing message`);
  return html;
}

/** Text as `renderToStaticMarkup` writes it. */
const escaped = (text: string) => text.replace(/&/g, "&amp;");

/** The section's settings form as the page editor mounts it, on the server. */
function form(type: DoctorType, props: Record<string, unknown>): string {
  return editorHtml(createElement(SectionPropsEditor, { type, props, onChange: () => {} }));
}

/** A bilingual default as its `{el, en}` pair. */
const pair = (value: unknown) => value as { el: string; en: string };

/** The names of the sub-fields of a list or an object field. */
function subFields(spec: SectionSpec, name: string): string[] {
  const field = spec.fields.find((candidate) => candidate.name === name);
  assert.ok(field?.kind === "list" || field?.kind === "object", `${spec.type}.${name} has sub-fields`);
  return field.fields.map((sub) => sub.name);
}
const listField = (spec: SectionSpec, name: string) => {
  const field = spec.fields.find((candidate) => candidate.name === name);
  assert.ok(field?.kind === "list", `${spec.type}.${name} is a list`);
  return field;
};

test("the six doctor sections each have a spec and a typed editor, and are offered to a doctor site", () => {
  const offered = new Set(sectionTypesFor("doctor").map((info) => info.type));
  for (const type of TYPES) {
    assert.equal(FIELD_SPECS[type]?.type, type, `${type} has no field spec`);
    assert.ok(Object.hasOwn(SECTION_EDITORS, type), `${type} still falls back to the generic props editor`);
    assert.ok(offered.has(type), `${type} is not a doctor section type`);
  }
});

test("data sources: the five sections that draw `practice` say so and point to «Ρυθμίσεις ιστότοπου → Ιατρείο»; intro-video keeps everything in its props", () => {
  for (const type of TYPES) {
    const data = FIELD_SPECS[type].data;
    const source = DOCTOR_SPECS[type];
    assert.equal(data?.source ?? null, source, `${type}: data source`);
    if (!data) continue;
    // «Επεξεργασία στοιχείων» opens the group of this source: the note names that very group.
    const group = SITE_GROUP_OF_SOURCE[data.source];
    assert.equal(group, "practice", type);
    assert.ok(data.note.includes(`«Ρυθμίσεις ιστότοπου → ${SITE_GROUP_LABELS[group]}»`), `${type}: the note names the group the data is edited in`);
    // The note also ends the preview's empty card («Η ενότητα «…» δεν έχει ακόμη περιεχόμενο. <note>»): full sentences
    // (the services note joins its two halves with a raised dot, UXF-32 review).
    assert.match(data.note, /^\p{Lu}.*για όλο τον ιστότοπο[.·] \p{L}.*\.$/u, `${type}: two full sentences`);
  }
});

test("label coverage: every field and sub-field of the six specs is the label the editor looks up, under sections.<type>.<path>", () => {
  for (const type of TYPES) {
    for (const { field, path } of walkFields(FIELD_SPECS[type].fields)) {
      const label = { label: field.label, description: field.description };
      assert.deepEqual(sectionPropLabels[type]?.[path], label, `${type}.${path}: sectionPropLabels`);
      assert.deepEqual(editorLabels[`sections.${type}.${path}`], label, `${type}.${path}: editorLabels`);
    }
  }
  // The sub-fields are exactly the keys the renderers read: a heading per CV group plus the languages
  // (`Cv`), and a rendition's and a poster's own keys (`mapVideoSources`, `mapVideoPosters`). The top-level
  // props are held to the registry entries by `section-editors.test.ts`.
  assert.deepEqual(subFields(FIELD_SPECS.cv, "headings"), [...CV_GROUPS, "languages"]);
  assert.deepEqual(subFields(FIELD_SPECS["intro-video"], "sources"), ["src", "type", "width"]);
  assert.deepEqual(subFields(FIELD_SPECS["intro-video"], "posters"), ["src", "width"]);
});

/**
 * Which heading props each renderer still falls back to for an empty value. Ported from the dr-deigmatias fork
 * (DESIGN §10 P1): services and intro-video have no title fallback (an empty title lets the kicker be the
 * heading), cv has no kicker fallback (an empty one is not shown).
 */
const HEADING_FALLBACKS: Record<DoctorType, { kicker: boolean; title: boolean }> = {
  services: { kicker: true, title: false },
  "intro-video": { kicker: true, title: false },
  cv: { kicker: false, title: true },
  credentials: { kicker: true, title: true },
  expertise: { kicker: true, title: true },
  insurance: { kicker: true, title: true },
};

test("a new section starts with a neutral heading; each field names the fallback its renderer draws, or says there is none", () => {
  // intro-video draws nothing without a file: compare it with one rendition in place.
  const video = { sources: [{ src: "/images/video/intro-720.mp4", width: 1280 }] };
  for (const type of TYPES) {
    const spec = FIELD_SPECS[type];
    const base: Record<string, unknown> = type === "intro-video" ? video : {};
    for (const prop of ["kicker", "title"] as const) {
      const value = spec.defaults[prop];
      const field = spec.fields.find((candidate) => candidate.name === prop);
      const fallback = pair(value).el;
      for (const locale of LOCALES) {
        // The new section draws its default heading.
        assert.ok(draw(type, { ...base, [prop]: value }, locale).includes(escaped(pair(value)[locale])), `${type}.${prop} ${locale}: the default is drawn`);
        const bare = draw(type, base, locale);
        if (HEADING_FALLBACKS[type][prop]) {
          // The default is the renderer's own fallback, so the inserted section reads as one stored without it.
          assert.ok(bare.includes(escaped(pair(value)[locale])), `${type}.${prop} ${locale}: the fallback is drawn`);
        } else {
          assert.ok(!bare.includes(`>${escaped(pair(value)[locale])}<`), `${type}.${prop} ${locale}: no fallback is drawn`);
        }
      }
      if (HEADING_FALLBACKS[type][prop]) {
        assert.ok(field?.description?.includes(`«${fallback}»`), `${type}.${prop}: the description names «${fallback}»`);
      } else {
        // An example («π.χ. «…»») may quote it; a promise («εμφανίζεται … «…»») may not.
        const promise = `εμφανίζεται[^.«]*«${fallback}»`;
        assert.ok(!new RegExp(promise).test(field?.description ?? ""), `${type}.${prop}: the description promises no fallback`);
      }
    }
    // An empty title promotes the kicker to the heading: both descriptions say so wherever that can happen.
    if (!HEADING_FALLBACKS[type].title) {
      const kickerField = spec.fields.find((candidate) => candidate.name === "kicker");
      const titleField = spec.fields.find((candidate) => candidate.name === "title");
      assert.ok(kickerField?.description?.includes(KICKER_BECOMES_TITLE), `${type}.kicker: says it becomes the title`);
      assert.ok(titleField?.description?.includes(TITLE_FALLS_BACK_TO_KICKER), `${type}.title: says the kicker takes its place`);
    }
  }
});

test("every picker card of the six specs renders on the doctor example, in both languages and at both heading levels", () => {
  for (const type of TYPES) {
    const spec = FIELD_SPECS[type];
    for (const card of pickerCards(spec)) {
      const props = defaultPropsFor(spec, card.variant?.value);
      for (const locale of LOCALES) {
        for (const as of ["h1", "h2"] as const) {
          const where = `${type} ${card.variant?.value ?? ""} ${locale} ${as}`;
          let html = "";
          assert.doesNotThrow(() => (html = draw(type, props, locale, as)), where);
          if (spec.data) {
            // The example has services, a CV, credentials, expertise and insurers: the section is drawn, under its default heading.
            assert.ok(html.includes(`<${as}`), `${where}: the section heading`);
            // The insurance strip (RS-UI-S03) is one slim row with its title and no kicker.
            const hasKicker = card.variant?.value !== "strip";
            assert.equal(html.includes(escaped(pair(props.kicker)[locale])), hasKicker, `${where}: the default kicker`);
            assert.ok(html.includes(escaped(pair(props.title)[locale])), `${where}: the default title`);
          } else {
            // No video file is invented: the section draws nothing until it has a usable one.
            assert.equal(html, "", where);
          }
        }
      }
    }
  }
});

test("cv: a new section has a heading for every group and for the languages, and closes with the registration line", () => {
  const spec = FIELD_SPECS.cv;
  const headings = asBag(spec.defaults.headings);
  assert.deepEqual(Object.keys(headings), [...CV_GROUPS, "languages"]);
  const practice = readers.getPractice("el");
  const html = draw("cv", defaultPropsFor(spec), "el");
  for (const group of CV_GROUPS) {
    const heading = `>${escaped(pair(headings[group]).el)}</h3>`;
    assert.equal(html.includes(heading), practice.cv[group].length > 0, `${group}: a heading exactly when the group has entries`);
  }
  assert.ok(practice.registrationNo, "the example has a registration number");
  assert.ok(html.includes(`${pair(spec.defaults.registrationNoLabel).el}: <span class="text-foreground">${practice.registrationNo}</span>`), html);
});

test("cv: the headings the form writes are the ones the registry hands to the section", () => {
  const props = defaultPropsFor(FIELD_SPECS.cv);
  const written: Array<Record<string, unknown>> = [];
  const tree = SECTION_EDITORS.cv({ props, onChange: (next) => written.push(next) });
  const widget = widgetAt(tree, "sections.cv.headings");
  assert.ok(widget, "the headings widget is in the tree");
  assert.deepEqual(widget.props.value, props.headings);
  (widget.props.onChange as (next: Record<string, unknown>) => void)({ ...asBag(props.headings), education: { el: "Εκπαίδευση", en: "Training" } });
  assert.equal(written.length, 1);
  assert.deepEqual({ ...written[0], headings: null }, { ...props, headings: null }, "every other prop stays");
  const element = registry.cv({ props: resolveLocale(written[0], "en"), locale: "en", as: "h2", readers }) as ReactElement<{
    headings: Record<string, string>;
  }>;
  assert.equal(element.props.headings.education, "Training");
  assert.equal(element.props.headings.languages, pair(asBag(props.headings).languages).en);
});

test("cv: «Κρυφές ομάδες» lists the five groups and the languages, ticks write the stored list, and the registry hands it to the section", () => {
  const spec = FIELD_SPECS.cv;
  const field = spec.fields.find((candidate) => candidate.name === "hiddenGroups");
  assert.ok(field?.kind === "choice-list", "a checklist");
  assert.equal(field.label, "Κρυφές ομάδες");
  assert.deepEqual(field.options.map((option) => option.value), [...CV_HIDEABLE]);
  assert.equal(field.options.find((option) => option.value === "languages")?.label, "Ξένες γλώσσες");
  assert.ok(!("hiddenGroups" in spec.defaults), "empty by default: a new section shows the whole CV");
  const props = defaultPropsFor(spec);
  const written: Array<Record<string, unknown>> = [];
  const tree = SECTION_EDITORS.cv({ props, onChange: (next) => written.push(next) });
  const widget = widgetAt(tree, "sections.cv.hiddenGroups");
  assert.ok(widget, "the checklist is in the editor");
  assert.deepEqual(widget.props.value, []);
  (widget.props.onChange as (next: string[]) => void)(["languages"]);
  assert.deepEqual(written[0].hiddenGroups, ["languages"]);
  const drawn = registry.cv({ props: resolveLocale(written[0], "el"), locale: "el", as: "h2", readers }) as ReactElement<{ hiddenGroups: string[] }>;
  assert.deepEqual(drawn.props.hiddenGroups, ["languages"]);
  // A new section hides nothing; the doctor example's CV then shows its languages, and ticking the box takes them out.
  const heading = "Ξένες γλώσσες";
  assert.ok(draw("cv", props, "el").includes(heading), "shown before");
  assert.ok(!draw("cv", written[0], "el").includes(heading), "hidden after the tick");
  assert.ok(draw("cv", { ...written[0], hiddenGroups: [] }, "el").includes(heading), "shown again when the tick is taken off");
});

test("credentials: a new section labels the registration number and the languages", () => {
  const spec = FIELD_SPECS.credentials;
  const practice = readers.getPractice("el");
  const html = draw("credentials", defaultPropsFor(spec), "el");
  assert.ok(html.includes(`${pair(spec.defaults.registrationNoLabel).el}: <span class="text-foreground">${practice.registrationNo}</span>`), html);
  assert.ok(html.includes(`${pair(spec.defaults.languagesLabel).el}: <span class="text-foreground">`), html);
});

test("intro-video: a new file row needs only its path — the width the form shows is the one stored, and the row is a usable source", () => {
  const spec = FIELD_SPECS["intro-video"];
  const url = (path: unknown) => String(path);
  for (const name of ["sources", "posters"] as const) {
    const list = listField(spec, name);
    const width = list.fields.find((field) => field.name === "width");
    assert.ok(width?.kind === "number", `${name}.width is a number`);
    assert.equal(list.newItem.width, width.default, `${name}: a new row stores the width its field shows`);
    assert.equal(list.newItem.src, "", `${name}: a new row names no invented file`);
  }
  const source = { ...structuredClone(listField(spec, "sources").newItem), src: "/images/video/intro-720.mp4" };
  const poster = { ...structuredClone(listField(spec, "posters").newItem), src: "content/media/video/intro-poster.webp" };
  assert.deepEqual(mapVideoSources([source], url), [{ src: "/images/video/intro-720.mp4", type: "video/mp4", width: 1280 }]);
  assert.deepEqual(mapVideoPosters([poster], url), [{ src: "content/media/video/intro-poster.webp", width: 1280 }]);
  // A row still without a path is not a source: the section stays hidden instead of drawing a dead player.
  assert.deepEqual(mapVideoSources([listField(spec, "sources").newItem], url), []);

  // With one file the inserted section is the player under its default heading; no video file is named before play.
  const props: Record<string, unknown> = { ...defaultPropsFor(spec), sources: [source], posters: [poster] };
  const html = draw("intro-video", props, "el");
  assert.ok(html.includes(pair(props.title).el) && html.includes(pair(props.kicker).el), html);
  assert.ok(html.includes("/media/video/intro-poster.webp 1280w") && !html.includes(".mp4"), html);
  // The size fields suggest 1920 × 1080 (their placeholders) — the 16:9 box the site draws for a section that stores neither.
  const size = (name: string) => spec.fields.find((field) => field.name === name);
  const [width, height] = [size("width"), size("height")];
  assert.ok(width?.kind === "number" && height?.kind === "number");
  assert.equal(width.default * 9, height.default * 16);
  assert.match(html, /aspect-ratio:16 \/ 9/);
});

test("intro-video: a file row that stores no width shows an empty width field — the player ignores the row, and the form does not pretend a 1280", () => {
  // Review round 1 of wave C: a cleared (or hand-written, width-less) row showed the default 1280 while the
  // renderer dropped it. The two row widths are `required`: no default applies, so nothing is shown for nothing.
  const spec = FIELD_SPECS["intro-video"];
  for (const name of ["sources", "posters"] as const) {
    const width = listField(spec, name).fields.find((field) => field.name === "width");
    assert.ok(width?.kind === "number" && width.required === true, `${name}.width is required`);
  }
  const sources = [{ src: "/images/video/a.mp4" }, { src: "/images/video/b.mp4", width: 640 }];
  const numbers = [...form("intro-video", { ...defaultPropsFor(spec), sources }).matchAll(/<input id="[^"]+"[^>]*type="number"[^>]*placeholder="(\d+)"[^>]*value="(\d*)"/g)];
  // The two rows' widths, then the section's own width and height. Review round 3 of wave C: those two showed
  // 1920 and 1080 while nothing was stored, but the player takes them only as a pair (`videoAspectRatio`) — an
  // owner who set one of them saw the other filled in and got the 16:9 box anyway. Empty, like the rows' widths.
  assert.deepEqual(
    numbers.map((match) => `value «${match[2]}», placeholder ${match[1]}`),
    ["value «», placeholder 1280", "value «640», placeholder 1280", "value «», placeholder 1920", "value «», placeholder 1080"],
  );
  const sized = [...form("intro-video", { ...defaultPropsFor(spec), height: 1350 }).matchAll(/type="number"[^>]*placeholder="(\d+)"[^>]*value="(\d*)"/g)];
  assert.deepEqual(sized.map((match) => match[2]), ["", "1350"], "a height alone: the width that is missing shows as missing");
  assert.equal(videoAspectRatio(undefined, 1350), "16 / 9");
  assert.equal(videoAspectRatio(1080, 1350), "1080 / 1350");
  assert.deepEqual(
    mapVideoSources(sources, (path) => String(path)).map((source) => source.width),
    [640],
    "the row without a width is not a source",
  );
});

test("the canvas: headings are edited in place, the shared icon is pickable, and the video's accessible name and file paths are not", () => {
  for (const type of TYPES) {
    const inline = inlineTextFields(FIELD_SPECS[type]);
    assert.ok(inline.includes("kicker") && inline.includes("title"), `${type}: the heading is edited in place`);
  }
  assert.ok(mediaFields(FIELD_SPECS.services).includes("defaultIcon"));
  assert.ok(!inlineTextFields(FIELD_SPECS["intro-video"]).includes("videoTitle"), "videoTitle is an aria-label, never text on the page");
  // A rendition or a poster is a path under public/ or the library, typed as text: no image pick lands on it.
  assert.deepEqual(mediaFields(FIELD_SPECS["intro-video"]).filter((path) => /^(sources|posters)./.test(path)), []);
  for (const label of ["registrationNoLabel", "languagesLabel"]) assert.ok(inlineTextFields(FIELD_SPECS.credentials).includes(label), label);
  assert.ok(inlineTextFields(FIELD_SPECS.cv).includes("registrationNoLabel"));
});

/** Every key `value` stores under `fields` is a field, down through list rows and nested objects. */
function assertStoredKeysAreFields(where: string, fields: readonly FieldSpec[], value: Record<string, unknown>) {
  const byName = new Map(fields.map((field) => [field.name, field]));
  for (const [key, stored] of Object.entries(value)) {
    const field = byName.get(key);
    assert.ok(field, `${where}.${key} is stored but the form has no field for it`);
    if (field.kind === "object") assertStoredKeysAreFields(`${where}.${key}`, field.fields, asBag(stored));
    if (field.kind === "list") {
      listRows(stored).forEach((row, index) => assertStoredKeysAreFields(`${where}.${key}[${index}]`, field.fields, asBag(row)));
    }
  }
}

test("nothing a doctor document stores for these sections is hidden from the form: every stored key, list rows and headings included, is a field", () => {
  const seen = new Set<string>();
  for (const [name, document] of [["example", EXAMPLE], ["coverage", COVERAGE]] as const) {
    for (const page of document.pages) {
      for (const section of page.sections) {
        if (!("type" in section) || !Object.hasOwn(DOCTOR_SPECS, section.type)) continue;
        seen.add(section.type);
        // The variant (`layout`) is edited by the layout chooser, not by a field.
        const { [FIELD_SPECS[section.type].variant?.name ?? ""]: _variant, ...props } = asBag(section.props);
        assertStoredKeysAreFields(`${name} ${page.slug} ${section.type}`, FIELD_SPECS[section.type].fields, props);
      }
    }
  }
  assert.deepEqual([...seen].sort(), [...TYPES].sort(), "each of the six types is stored somewhere in the two documents");
});

test("each form mounts on the server: the data note before the fields, every label in Greek, lists with their add button", () => {
  for (const type of TYPES) {
    const spec = FIELD_SPECS[type];
    const html = form(type, defaultPropsFor(spec));
    assert.ok(html.includes("<legend>Περιεχόμενο</legend>"), `${type}: the content group`);
    if (spec.data) {
      const note = html.indexOf(spec.data.note);
      assert.ok(note > 0 && note < html.indexOf("<legend>Περιεχόμενο</legend>"), `${type}: the note comes first`);
    }
    for (const { field } of walkFields(spec.fields)) {
      // A list's sub-fields are drawn per row, and a new section has no rows yet; every other label is on screen.
      const inRow = spec.fields.some((top) => top.kind === "list" && top.fields.includes(field));
      if (inRow) continue;
      // A field of one look only (the insurance strip's button, RS-UI-S03) is on screen in the form of that look.
      const looks = field.showIf && "variants" in field.showIf ? field.showIf.variants : null;
      const hidden = looks !== null && spec.variant !== undefined && !looks.includes(spec.variant.default);
      const shownIn = hidden ? form(type, defaultPropsFor(spec, looks[0])) : html;
      assert.ok(shownIn.includes(`>${field.label}`), `${type}: «${field.label}» is not drawn`);
    }
    assert.ok(!html.includes("sections."), `${type}: a raw label key is shown`);
  }

  // cv: the six headings are inside the «Τίτλοι ομάδων» group, each showing the default wording.
  const cv = form("cv", defaultPropsFor(FIELD_SPECS.cv));
  assert.match(cv, /<fieldset class="field object-field"[^>]*><legend class="field-label">Τίτλοι ομάδων<\/legend>/);
  for (const group of [...CV_GROUPS, "languages"]) {
    assert.ok(cv.includes(`value="${escaped(pair(asBag(FIELD_SPECS.cv.defaults.headings)[group]).el)}"`), group);
  }

  // intro-video: empty lists say so and offer their add button; stored rows are titled and show their path and width.
  const empty = form("intro-video", defaultPropsFor(FIELD_SPECS["intro-video"]));
  assert.equal([...empty.matchAll(/Καμία εγγραφή ακόμη\./g)].length, 3);
  assert.ok(empty.includes(">Προσθήκη: αρχείο βίντεο</button>") && empty.includes(">Προσθήκη: εικόνα</button>"), empty);
  assert.ok(empty.includes(">Προσθήκη: αρχείο υποτίτλων</button>"), "plan 36: the captions list");
  assert.ok(!empty.includes("Πολλές εικόνες"), "paths, not library images: no multi-image picker");
  const stored = COVERAGE.pages.flatMap((page) => page.sections).find((section) => "type" in section && section.type === "intro-video");
  assert.ok(stored && "props" in stored);
  const filled = form("intro-video", asBag(stored.props));
  assert.ok(filled.includes(">Αρχείο βίντεο 1<") && filled.includes(">Αρχείο βίντεο 2<") && filled.includes(">Εικόνα 1<"), filled);
  assert.ok(filled.includes('value="/images/video/intro-1080.mp4"') && filled.includes('value="854"'), filled);
  // Only the captions list is empty: the coverage section names no caption file.
  assert.equal([...filled.matchAll(/Καμία εγγραφή ακόμη\./g)].length, 1);
});

test("the cv's «Σύμπτυξη ομάδων» hint names the number of entries the renderer keeps (the hint is one literal, so it cannot read the constant)", () => {
  const collapse = FIELD_SPECS.cv.fields.find((field) => field.name === "collapse");
  assert.ok(collapse?.description?.includes(`τις πρώτες ${CV_COLLAPSE_AFTER} εγγραφές`), collapse?.description);
});
