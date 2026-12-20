import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { shownPhoto, withPhoto } from "@/app/admin/hero-background-field";
import { SectionPropsEditor } from "@/app/admin/section-editors";
import { SECTION_EDITORS } from "@/lib/test-fixtures/section-editor-table";
import { registry } from "@/components/sections";
import { resolveLocale } from "@/lib/content-resolve";
import {
  DOCTOR_HERO_LAYOUTS,
  DOCTOR_HERO_POSITIONS,
  HERO_BACKGROUND_BLUR_PROP,
  HERO_BACKGROUND_SOURCE_PROP,
  HERO_VEIL_DEFAULT,
  HERO_VEIL_MAX,
  HERO_VEIL_MIN,
  heroEditorFields,
  resolveHeroLayout,
  resolveHeroPosition,
  resolveHeroVeil,
} from "@/lib/doctor-hero";
import { editorLabels, sectionPropLabels } from "@/lib/editor-labels.el";
import { walkFields } from "@/lib/field-spec-helpers";
import { FIELD_SPECS } from "@/lib/field-specs";
import { frameKey } from "@/lib/image-frame";
import { createReaders, type Readers } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import { EDITOR_VARIANTS, EXPECTED_WIDGETS, PENDING_READS, SECTION_PROPS } from "@/lib/test-fixtures/section-editors";
import { EditorProvider as Provider, widgetAt, widgetPaths } from "@/lib/test-fixtures/spec-harness";
import { GRAIN_PROP } from "@/lib/tone";

/*
 * `EDITOR_VARIANTS` (one bag per form an editor can show), `SECTION_PROPS` (what each renderer reads) and
 * `EXPECTED_WIDGETS` (literal widget lists) live in `test-fixtures/section-editors/`, one file per section
 * group (plan 34), so the packages that add a group's specs never edit the same file.
 */

/** Every widget `path` an editor renders, over all its forms. */
function editorPaths(type: string): string[] {
  const variants = EDITOR_VARIANTS[type] ?? [{}];
  return variants.flatMap((props) => widgetPaths(SECTION_EDITORS[type]({ props, onChange: () => {} })));
}

/**
 * `npm run lint:editor-labels` only checks that every *schema leaf* has a
 * Greek label, and a section's `props` is an untyped record — so nothing else
 * would notice a typed editor pointing a widget at a `sections.<type>.<prop>`
 * key nobody wrote, which the operator would then see as the raw key. The
 * editors are hook-free function components, so they can be called directly
 * to read the element tree they render, without a React renderer.
 */
test("every widget of every typed section editor has a Greek label", () => {
  const types = Object.keys(SECTION_EDITORS);
  assert.ok(types.length > 0, "no typed section editors registered");
  for (const type of types) {
    const paths = editorPaths(type);
    assert.ok(paths.length > 0, `the ${type} editor renders no labelled widgets`);
    for (const path of paths) {
      assert.ok(path in editorLabels, `the ${type} editor uses "${path}", which has no entry in editor-labels.el.ts`);
      assert.ok(
        path.startsWith(`sections.${type}.`),
        `the ${type} editor uses "${path}" — its labels belong under sections.${type}.*`,
      );
    }
  }
});

/**
 * The add-section picker creates every section as `{type, props: {}}`, and the
 * generic editor shows an empty bag as «Χωρίς ρυθμίσεις.» — no field to type
 * into. `prose` needs its `body` to render at all, so it must have a typed
 * editor that offers it from the very first keystroke.
 */
test("the prose editor offers its heading and body, so a section added with empty props can be written", () => {
  assert.ok(Object.hasOwn(SECTION_EDITORS, "prose"), "prose has no typed editor");
  assert.deepEqual(widgetPaths(SECTION_EDITORS.prose({ props: {}, onChange: () => {} })), EXPECTED_WIDGETS.prose);
});

/** The props of `type`'s typed editor: its widgets' paths over all its forms, without the `sections.<type>.` they all share. */
function editorProps(type: string): string[] {
  const prefix = `sections.${type}.`;
  const widgets = [...new Set(editorPaths(type))].map((path) => path.slice(prefix.length));
  // A picker with a frame choice also writes `<name>Frame` (IMAGE-FRAME-DESIGN §3.2): its radios are not a widget of their own.
  const frames = walkFields(FIELD_SPECS[type]?.fields ?? [])
    .filter(({ field, depth }) => depth === 0 && field.kind === "media" && field.frame !== undefined)
    .map(({ path }) => frameKey(path));
  // A photo that takes a video (RS-UI-HERO-VIDEO) also writes its sibling list, from lines under the picker.
  const videos = walkFields(FIELD_SPECS[type]?.fields ?? []).flatMap(({ field, depth }) =>
    depth === 0 && field.kind === "media" && field.video ? [field.video.field] : [],
  );
  // «Υφή» (RS-UI-GRAIN) is drawn by `renderSection`'s wrapper, not by a section's registry entry, so the parity leaves it out.
  return [...new Set([...widgets, ...frames, ...videos])].filter((prop) => prop !== GRAIN_PROP);
}

test("each typed section editor writes exactly the props its section reads", () => {
  assert.deepEqual(
    Object.keys(SECTION_EDITORS).sort(),
    Object.keys(SECTION_PROPS).sort(),
    "a typed editor needs an entry in SECTION_PROPS naming the props its section reads",
  );
  for (const type of Object.keys(SECTION_EDITORS)) {
    const written = [...SECTION_PROPS[type], ...(PENDING_READS[type] ?? [])];
    assert.deepEqual([...editorProps(type)].sort(), written.sort(), `the ${type} editor`);
  }
});

/** The document every registry entry is run against: the doctor example, never the working-tree `content/content.json`. */
const PARITY_DOCUMENT = "content/examples/doctor.content.json";

let parityReaders: Readers | null = null;

function readersFor(): Readers {
  parityReaders ??= createReaders(parseContent(JSON.parse(readFileSync(resolve(process.cwd(), PARITY_DOCUMENT), "utf8"))), {
    assertSample: false,
  });
  return parityReaders;
}

/** The prop names a registry entry asks its `props` for while it builds its element — `props` here records every key read. */
function propsReadByRegistry(type: string): string[] | null {
  const entry = registry[type];
  if (!entry) return null;
  const readers = readersFor();
  const reads = new Set<string>();
  const props = new Proxy<Record<string, unknown>>(
    {},
    {
      get(_target, key) {
        if (typeof key === "string") reads.add(key);
        return undefined;
      },
    },
  );
  entry({ props, locale: "el", as: "h2", readers });
  return [...reads];
}

test("every prop a typed editor writes is one its registry entry reads, and the reverse", () => {
  for (const type of Object.keys(SECTION_EDITORS)) {
    const reads = propsReadByRegistry(type);
    assert.ok(reads, `${type} has a typed editor, so it needs a registry entry to be checked against`);
    const pending = PENDING_READS[type] ?? [];
    for (const prop of editorProps(type)) {
      if (pending.includes(prop)) {
        assert.ok(!reads.includes(prop), `the registry now reads "${prop}" of ${type}: remove it from PENDING_READS`);
        continue;
      }
      assert.ok(reads.includes(prop), `the ${type} editor writes "${prop}", which the registry entry never reads`);
    }
    for (const prop of reads) {
      assert.ok(editorProps(type).includes(prop), `the registry reads "${prop}" of ${type}, which its editor has no field for`);
    }
  }
});

// --- contact-form (plan 23): the copy around a form, and which form it shows ---------------------


/** The editor for a `contact-form` section as the page editor draws it, on the server. */
function renderContactForm(props: Record<string, unknown>, formIds?: string[]): string {
  return renderToStaticMarkup(
    createElement(Provider, null, createElement(SectionPropsEditor, { type: "contact-form", props, onChange: () => {}, formIds })),
  );
}

test("the contact-form editor edits the copy as bilingual fields and the form as a dropdown, all under sections.contact-form.*", () => {
  const tree = SECTION_EDITORS["contact-form"]({ props: {}, onChange: () => {}, formIds: ["contact"] });
  assert.deepEqual(
    widgetPaths(tree),
    ["title", "intro", "consentText", "disabledNotice", "formId"].map((prop) => `sections.contact-form.${prop}`),
  );
  // The consent wording and the notice are paragraphs; the heading and intro are one line.
  const multiline = (prop: string) => widgetAt(tree, `sections.contact-form.${prop}`)?.props.multiline;
  assert.deepEqual([multiline("title"), multiline("intro"), multiline("consentText"), multiline("disabledNotice")], [false, false, true, true]);
});

test("the «Ποια φόρμα» dropdown lists every forms[] id, is labelled and described, and shows the stored one", () => {
  const out = renderContactForm({ formId: "booking" }, ["contact", "booking"]);
  const label = out.match(/<label class="field-label" for="([^"]+)">Ποια φόρμα<\/label>/);
  assert.ok(label, out);
  assert.match(out, new RegExp(`<select id="${label[1].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*aria-describedby="[^"]+"`), "the select carries the label's id and the description");
  assert.match(out, /<option value="contact">contact<\/option>/);
  assert.match(out, /<option value="booking" selected="">booking<\/option>/, "the stored form is the selected one");
  assert.ok(out.includes("Το αναγνωριστικό από τη λίστα «Φόρμες»."), "the description from the label");
  assert.ok(!out.includes("δεν υπάρχει τέτοια φόρμα"), "every stored id names a form here");
});

test("a stored formId that names no form stays in the dropdown, marked — so the editor shows what is stored and does not repoint the section", () => {
  const stale = renderContactForm({ formId: "gone" }, ["contact"]);
  assert.match(stale, /<option value="gone" selected="">gone \(δεν υπάρχει τέτοια φόρμα\)<\/option>/);
  assert.match(stale, /<option value="contact">contact<\/option>/);

  // No formId reads as "contact", as the section does — marked when the document defines no such form.
  const unset = renderContactForm({}, ["booking"]);
  assert.match(unset, /<option value="contact" selected="">contact \(δεν υπάρχει τέτοια φόρμα\)<\/option>/);
  assert.match(renderContactForm({}, ["contact", "booking"]), /<option value="contact" selected="">contact<\/option>/);
  assert.match(renderContactForm({ formId: "" }, ["contact"]), /<option value="contact" selected="">contact<\/option>/, "a blank formId is the default too");
});

test("with no forms to choose from the dropdown gives way to a pointer to «Φόρμες»", () => {
  for (const formIds of [[], undefined]) {
    const out = renderContactForm({}, formIds);
    assert.ok(out.includes("Δημιουργήστε πρώτα μια φόρμα στις «Ρυθμίσεις ιστότοπου» → «Φόρμες»."), out);
    assert.ok(out.includes("Ποια φόρμα"), "the field is still named");
    assert.ok(!out.includes("<select"), "and there is nothing to select");
  }
});

test("choosing a form writes formId and keeps every other prop of the bag, including ones no widget shows", () => {
  const props = { title: { el: "Στείλτε μας μήνυμα", en: "Send us a message" }, rhythm: "compact", formId: "contact" };
  const written: Array<Record<string, unknown>> = [];
  const tree = SECTION_EDITORS["contact-form"]({ props, onChange: (next) => written.push(next), formIds: ["contact", "booking"] });

  const dropdown = widgetAt(tree, "sections.contact-form.formId");
  assert.ok(dropdown, "the formId widget is in the tree");
  (dropdown.props.onChange as (next: string) => void)("booking");
  assert.deepEqual(written, [{ ...props, formId: "booking" }]);

  // A bilingual field writes its own key and leaves formId alone.
  const consent = widgetAt(tree, "sections.contact-form.consentText");
  assert.ok(consent);
  (consent.props.onChange as (next: { el: string; en: string }) => void)({ el: "Συναίνεση", en: "Consent" });
  assert.deepEqual(written[1], { ...props, consentText: { el: "Συναίνεση", en: "Consent" } });
});

// --- doctor-hero (p33-34): the layout choice and the centred layout's photo controls ---------------

const HERO = "sections.doctor-hero.";

/** The `doctor-hero` editor for a bag: its element tree, the field names it shows (below `sections.doctor-hero.`), and what its widgets have written back. */
function heroEditor(props: Record<string, unknown>) {
  const written: Array<Record<string, unknown>> = [];
  const tree = SECTION_EDITORS["doctor-hero"]({ props, onChange: (next) => written.push(next) });
  return { tree, written, fields: widgetPaths(tree).map((path) => path.slice(HERO.length)) };
}

/** The widget at `HERO + name`, with its `onChange` typed for a call. */
function heroWidget(editor: ReturnType<typeof heroEditor>, name: string) {
  const widget = widgetAt(editor.tree, HERO + name);
  assert.ok(widget, `the doctor-hero form has no ${name} field`);
  return { props: widget.props, write: widget.props.onChange as (next: unknown) => void };
}

test("doctor-hero: the split form opens with the layout choice, then the text and portrait fields, then the background controls", () => {
  // An absent, a null and an unknown layout are the split layout, as the renderer reads them.
  for (const props of [{}, { layout: "split" }, { layout: null }, { layout: "diagonal" }, { layout: "Centered" }]) {
    const { fields } = heroEditor(props);
    assert.deepEqual(fields, ["layout", ...heroEditorFields("split")], JSON.stringify(props));
    for (const shown of ["background", "backgroundVeil", "backgroundPosition", "backgroundFocusX"]) {
      assert.ok(fields.includes(shown), `${shown} is drawn while split (${JSON.stringify(props)})`);
    }
  }
});

test("doctor-hero: the centred form shows the background controls and hides the kicker, the portrait and its alt text", () => {
  const { fields } = heroEditor({ layout: "centered" });
  assert.deepEqual(fields, ["layout", ...heroEditorFields("centered")]);
  for (const hidden of ["kicker", "portrait", "portraitAlt"]) assert.ok(!fields.includes(hidden), `${hidden} is ignored while centred`);
  for (const shown of ["doctorName", "specialty", "trustLine", "background", "backgroundVeil", "backgroundPosition"]) {
    assert.ok(fields.includes(shown), `${shown} is drawn while centred`);
  }
});

test("doctor-hero: the layout and the photo position offer exactly the keywords the renderer knows, and show the default for a missing or unknown one", () => {
  const layout = (props: Record<string, unknown>) => heroWidget(heroEditor(props), "layout").props;
  const options = layout({}).options as Array<{ value: string; label: string }>;
  assert.deepEqual(options.map((o) => o.value), [...DOCTOR_HERO_LAYOUTS]);
  assert.deepEqual(options.map((o) => o.label), [
    "Με πορτρέτο",
    "Κεντραρισμένο",
    "Πλήρης φωτογραφία",
    "Μόνο κείμενο",
    "Χρώμα και φωτογραφία",
    "Φωτογραφία, κείμενο κάτω αριστερά",
  ]);
  for (const option of options) assert.equal(resolveHeroLayout(option.value), option.value, "a layout the renderer would not honour");
  const shownLayout = (stored: unknown) => layout(stored === undefined ? {} : { layout: stored }).value;
  assert.deepEqual([undefined, "split", null, "diagonal", "Centered", 1].map(shownLayout), ["split", "split", "split", "split", "split", "split"]);
  assert.equal(shownLayout("centered"), "centered");

  const position = (stored: unknown) => heroWidget(heroEditor({ layout: "centered", backgroundPosition: stored }), "backgroundPosition").props;
  const positions = position(undefined).options as Array<{ value: string; label: string }>;
  assert.deepEqual(positions.map((o) => o.value), [...DOCTOR_HERO_POSITIONS]);
  assert.deepEqual(positions.map((o) => o.label), ["Πάνω", "Στο κέντρο", "Κάτω"]);
  for (const option of positions) assert.equal(resolveHeroPosition(option.value), option.value);
  assert.deepEqual([undefined, "center", "left", null, "50% 50%"].map((stored) => position(stored).value), ["center", "center", "center", "center", "center"]);
  assert.equal(position("top").value, "top");
  assert.equal(position("bottom").value, "bottom");
});

test("doctor-hero: choosing writes the keyword and keeps every other prop, the kicker and portrait a centred hero hides included, so switching back and forth loses nothing", () => {
  const props = {
    layout: "split",
    kicker: { el: "Ουρολογική Κλινική", en: "Urology Clinic" },
    portrait: "content/media/portrait.png",
    portraitAlt: { el: "Πορτρέτο", en: "Portrait" },
    background: "content/media/hero-bg.jpg",
    rhythm: "compact",
  };
  const split = heroEditor(props);
  heroWidget(split, "layout").write("centered");
  assert.deepEqual(split.written, [{ ...props, layout: "centered" }]);

  const centred = heroEditor(split.written[0]);
  heroWidget(centred, "backgroundPosition").write("bottom");
  heroWidget(centred, "layout").write("split");
  assert.deepEqual(centred.written, [{ ...props, layout: "centered", backgroundPosition: "bottom" }, { ...props, layout: "split" }]);
  // Every prop the round trip started with is still in the bag it ends with.
  for (const key of Object.keys(props)) assert.ok(key in centred.written[1], `${key} survived the layout switch`);
});

test("doctor-hero: the background is an image field with the media picker, written as a path", () => {
  const editor = heroEditor({ layout: "centered", background: "content/media/hero-bg.jpg" });
  const background = heroWidget(editor, "background");
  assert.equal(background.props.value, "content/media/hero-bg.jpg");
  background.write("content/media/clinic.jpg");
  background.write(null);
  assert.deepEqual(editor.written, [
    { layout: "centered", background: "content/media/clinic.jpg" },
    { layout: "centered", background: null },
  ]);
  // No background yet reads as no path (the field is empty, the site shows the plain page background).
  assert.equal(heroWidget(heroEditor({ layout: "centered" }), "background").props.value, null);
});

test("doctor-hero: the photo field is the picker with a blur choice, and the blur and sideways position are stored with the photo's three props (DRK1112)", () => {
  const editor = heroEditor({ layout: "centered", background: "content/media/gallery/a.jpg" });
  const background = heroWidget(editor, "background");
  assert.deepEqual(background.props.blur, { sourceField: HERO_BACKGROUND_SOURCE_PROP, levelField: HERO_BACKGROUND_BLUR_PROP });
  assert.equal(heroEditor({ layout: "centered" }).fields.filter((name) => name.startsWith("background")).join(), "background,backgroundVeil,backgroundPosition,backgroundFocusX", "the blur has no field of its own");
  // The sideways position: the three keywords, the centre shown for a missing or unknown one, written with every other prop kept.
  const focus = (stored: unknown) => heroWidget(heroEditor({ layout: "centered", backgroundFocusX: stored }), "backgroundFocusX").props;
  assert.deepEqual((focus(undefined).options as Array<{ value: string; label: string }>).map((option) => [option.value, option.label]), [["left", "Αριστερά"], ["center", "Στο κέντρο"], ["right", "Δεξιά"]]);
  assert.deepEqual([undefined, "left", "right", "top", null, 3].map((stored) => focus(stored).value), ["center", "left", "right", "center", "center", "center"]);
  const edit = heroEditor({ layout: "centered", background: "content/media/gallery/a.jpg" });
  heroWidget(edit, "backgroundFocusX").write("left");
  assert.deepEqual(edit.written, [{ layout: "centered", background: "content/media/gallery/a.jpg", backgroundFocusX: "left" }]);
});

test("the photo's three props are written together: a blur keeps the photo it came from, none gives it back and drops the helpers, a clear takes all three (DRK1112)", () => {
  const keys = { field: "background", sourceField: HERO_BACKGROUND_SOURCE_PROP, levelField: HERO_BACKGROUND_BLUR_PROP };
  const bag = { layout: "centered", backgroundVeil: 70 };
  assert.deepEqual(withPhoto(bag, keys, "content/media/hero/a-blur-soft.jpg", "content/media/a.jpg", "soft"), {
    ...bag,
    background: "content/media/hero/a-blur-soft.jpg",
    backgroundSource: "content/media/a.jpg",
    backgroundBlur: "soft",
  });
  const blurred = { ...bag, background: "content/media/hero/a-blur-soft.jpg", backgroundSource: "content/media/a.jpg", backgroundBlur: "soft" };
  assert.deepEqual(withPhoto(blurred, keys, "content/media/a.jpg", null, "none"), { ...bag, background: "content/media/a.jpg" });
  assert.deepEqual(withPhoto(blurred, keys, "content/media/a.jpg", "content/media/a.jpg", "none"), { ...bag, background: "content/media/a.jpg" }, "none keeps no helper");
  assert.deepEqual(withPhoto(blurred, keys, null, null, "none"), { ...bag, background: null });
  assert.ok(!("backgroundSource" in withPhoto(blurred, keys, "content/media/b.jpg", null, "soft")), "no source, no helpers");
  assert.equal(blurred.backgroundBlur, "soft", "the bag it was given is not changed");
});

test("the photo the blur field shows: the source while a blur is on, else the stored photo, so a late blur answer can tell the photo changed (DRK1112)", () => {
  const keys = { field: "background", sourceField: HERO_BACKGROUND_SOURCE_PROP, levelField: HERO_BACKGROUND_BLUR_PROP };
  const blurred = { background: "content/media/hero/a-blur-soft.jpg", backgroundSource: "content/media/a.jpg", backgroundBlur: "soft" };
  assert.equal(shownPhoto(blurred, keys), "content/media/a.jpg");
  assert.equal(shownPhoto({ ...blurred, backgroundBlur: "none" }, keys), "content/media/hero/a-blur-soft.jpg");
  assert.equal(shownPhoto({ background: "content/media/b.jpg" }, keys), "content/media/b.jpg");
  assert.equal(shownPhoto({ background: null }, keys), null);
  assert.equal(shownPhoto({}, keys), null);
  assert.notEqual(shownPhoto({ background: "content/media/b.jpg" }, keys), shownPhoto(blurred, keys), "a photo picked meanwhile differs from the one the request started from");
});

test("doctor-hero: the veil field shows the number the site uses, stores a typed number, and a cleared field removes the key instead of storing 0", () => {
  const stored = { layout: "centered", background: "content/media/hero-bg.jpg", backgroundVeil: 62 };
  const editor = heroEditor(stored);
  const veil = heroWidget(editor, "backgroundVeil");
  assert.deepEqual([veil.props.min, veil.props.max], [HERO_VEIL_MIN, HERO_VEIL_MAX]);
  assert.equal(veil.props.value, 62);

  veil.write(80);
  veil.write(undefined);
  assert.deepEqual(editor.written[0], { ...stored, backgroundVeil: 80 });
  assert.ok(!Object.hasOwn(editor.written[1], "backgroundVeil"), "the key is deleted, not set to undefined, null or 0");
  assert.deepEqual(editor.written[1], { layout: "centered", background: "content/media/hero-bg.jpg" });

  // What it shows is what the renderer uses: the default while nothing is stored, a stray number moved into range.
  const resolveShown = veil.props.resolve as (value: number | undefined) => number;
  assert.equal(resolveShown(undefined), HERO_VEIL_DEFAULT);
  for (const value of [0, 62, 1000]) assert.equal(resolveShown(value), resolveHeroVeil(value));
  // A bag without the key, or with something that is not a number, has nothing stored.
  for (const bag of [{}, { backgroundVeil: "60" }, { backgroundVeil: null }, { backgroundVeil: Number.NaN }]) {
    assert.equal(heroWidget(heroEditor({ layout: "centered", ...bag }), "backgroundVeil").props.value, undefined, JSON.stringify(bag));
  }
});

test("doctor-hero: what the form writes is what the registry entry draws", () => {
  const readers = createReaders(
    parseContent(JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8"))),
    { assertSample: false },
  );
  const drawn = (bag: Record<string, unknown>) =>
    (registry["doctor-hero"]({ props: resolveLocale(bag, "el"), locale: "el", as: "h1", readers }) as ReactElement<Record<string, unknown>>).props;

  // Fill a fresh section in, as the form would: pick the centred layout, a photo, a veil and a position.
  let bag: Record<string, unknown> = {};
  const fill = (name: string, value: unknown) => {
    const editor = heroEditor(bag);
    heroWidget(editor, name).write(value);
    bag = editor.written[0];
  };
  fill("layout", "centered");
  fill("background", "content/media/hero-bg.jpg");
  fill("backgroundVeil", 62);
  fill("backgroundPosition", "bottom");
  const centred = drawn(bag);
  assert.deepEqual(
    [centred.layout, centred.backgroundSrc, centred.backgroundVeil, centred.backgroundPosition],
    ["centered", "content/media/hero-bg.jpg", 62, "bottom"],
  );

  // Cleared, the veil is the default again; the split layout ignores the photo but the form keeps it.
  fill("backgroundVeil", undefined);
  assert.equal(drawn(bag).backgroundVeil, HERO_VEIL_DEFAULT);
  fill("layout", "split");
  assert.equal(drawn(bag).layout, "split");
  assert.equal(bag.background, "content/media/hero-bg.jpg");
});

test("doctor-hero: the labels the form shows are the ones sectionPropLabels documents, and the layout's says where the mark comes from", () => {
  for (const prop of ["layout", "background", "backgroundVeil", "backgroundPosition"]) {
    assert.deepEqual(editorLabels[HERO + prop], sectionPropLabels["doctor-hero"][prop], `${prop}: the two label sets drifted apart`);
    assert.match(editorLabels[HERO + prop].label, /\p{Script=Greek}/u, prop);
    assert.match(editorLabels[HERO + prop].description, /\p{Script=Greek}/u, prop);
  }
  // The centred hero's mark is identity.logo, never a section prop: the description says so, in its rest behind «Περισσότερα» (V3-9).
  assert.match(FIELD_SPECS["doctor-hero"].variant?.more ?? "", /λογότυπο της Ταυτότητας/);
});

test("doctor-hero: the whole form mounts on the server — radio buttons with the stored choices checked, and the veil showing the number the site uses", () => {
  // A form built from hooks (labels, pickers, the veil's draft state) only proves itself by being rendered.
  const html = (props: Record<string, unknown>) =>
    renderToStaticMarkup(createElement(Provider, null, createElement(SectionPropsEditor, { type: "doctor-hero", props, onChange: () => {} })));
  const radios = (markup: string) =>
    [...markup.matchAll(/<input[^>]*type="radio"[^>]*>/g)].map((m) => ({ value: /value="([^"]*)"/.exec(m[0])?.[1], checked: m[0].includes('checked=""') }));
  const veil = (markup: string) => /<input[^>]*type="number"[^>]*>/.exec(markup)?.[0] ?? null;

  // Split: the layout choice, the portrait size (normal checked), then the same background controls as centred.
  const split = html({});
  assert.deepEqual(radios(split), [
    { value: "split", checked: true },
    { value: "centered", checked: false },
    { value: "full-bleed", checked: false },
    { value: "text-only", checked: false },
    { value: "color-photo", checked: false },
    { value: "photo-low", checked: false },
    { value: "normal", checked: true },
    { value: "large", checked: false },
    { value: "none", checked: true },
    { value: "soft", checked: false },
    { value: "strong", checked: false },
    { value: "top", checked: false },
    { value: "center", checked: true },
    { value: "bottom", checked: false },
    { value: "left", checked: false },
    { value: "center", checked: true },
    { value: "right", checked: false },
    // «Θολό φόντο» (split only): «Πίσω από όλο το κείμενο» is the default.
    { value: "all", checked: true },
    { value: "clear", checked: false },
  ]);
  assert.ok(veil(split)?.includes('value="70"'), "the veil field shows the default, 70");

  // Centred, nothing else set: the position is the centre and the veil field shows the default, 70.
  const centred = html({ layout: "centered" });
  assert.deepEqual(radios(centred), [
    { value: "split", checked: false },
    { value: "centered", checked: true },
    { value: "full-bleed", checked: false },
    { value: "text-only", checked: false },
    { value: "color-photo", checked: false },
    { value: "photo-low", checked: false },
    { value: "none", checked: true },
    { value: "soft", checked: false },
    { value: "strong", checked: false },
    { value: "top", checked: false },
    { value: "center", checked: true },
    { value: "bottom", checked: false },
    { value: "left", checked: false },
    { value: "center", checked: true },
    { value: "right", checked: false },
  ]);
  const shown = veil(centred);
  assert.ok(shown?.includes('value="70"') && shown.includes('placeholder="70"') && shown.includes('min="50"') && shown.includes('max="95"'), String(shown));

  // A stored position and veil are the ones shown; a stray veil is shown moved into range, as the site draws it.
  const set = html({ layout: "centered", backgroundPosition: "top", backgroundVeil: 62 });
  assert.equal(radios(set).find((r) => r.checked && ["top", "center", "bottom"].includes(String(r.value)))?.value, "top");
  assert.equal(radios(html({ layout: "centered", backgroundFocusX: "right" })).filter((r) => r.checked).map((r) => r.value).join(), "centered,none,center,right", "the sideways focus shown is the stored one");
  assert.equal(radios(html({ layout: "centered", backgroundBlur: "strong", background: "content/media/hero/a-blur-strong.jpg", backgroundSource: "content/media/a.jpg" })).filter((r) => r.checked).map((r) => r.value).join(), "centered,strong,center,center", "the blur shown is the stored one");
  assert.ok(veil(set)?.includes('value="62"'));
  assert.ok(veil(html({ layout: "centered", backgroundVeil: 1000 }))?.includes('value="95"'));
  assert.ok(veil(html({ layout: "centered", backgroundVeil: "60" }))?.includes('value="70"'), "a string is no number: the default");

  // The labels are the Greek ones, and each radio group is named and described.
  assert.ok(centred.includes(">Διάταξη<") && centred.includes(">Σκίαση φόντου (%)<") && centred.includes(">Θέση φωτογραφίας<"));
  assert.ok(centred.includes(">Θόλωμα φωτογραφίας<") && centred.includes(">Οριζόντια θέση φωτογραφίας<"));
  assert.equal([...centred.matchAll(/role="radiogroup"/g)].length, 4, "layout, blur, position and sideways position");
  assert.ok(centred.includes("Κεντραρισμένο") && centred.includes("Στο κέντρο"));
});
