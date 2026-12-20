import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DROPPED_KEYS_IGNORE, findDroppedKeys } from "@/lib/dropped-keys";
import {
  BlogIndex,
  BlogPost,
  ContentSchema,
  FreeformElement,
  IconRef,
  MediaIndex,
  contentIssuePath,
  isSupportedVertical,
  narrowToDoctor,
  parseContent,
  type Content,
  resolveOgImage,
  SUPPORTED_VERTICALS,
} from "@/lib/schema";
import { SOCIAL_PLATFORMS } from "@/lib/socials";

/** One field of each FormFieldType, for the forms[] fixture below. */
const ALL_FIELD_TYPES_FORM = {
  id: "contact-request",
  name: { el: "Αίτημα επικοινωνίας", en: "Contact request" },
  fields: [
    { id: "name", type: "text", label: { el: "Όνομα", en: "Name" } },
    { id: "email", type: "email", label: { el: "Email", en: "Email" } },
    { id: "phone", type: "phone", label: { el: "Τηλέφωνο", en: "Phone" } },
    { id: "message", type: "message", label: { el: "Μήνυμα", en: "Message" } },
    {
      id: "topic",
      type: "dropdown",
      label: { el: "Θέμα", en: "Topic" },
      options: [{ id: "general", label: { el: "Γενικό", en: "General" } }],
    },
    { id: "consent", type: "checkbox", label: { el: "Συναινώ", en: "I agree" }, required: true },
    { id: "date", type: "date", label: { el: "Ημερομηνία", en: "Date" } },
    { id: "attachment", type: "file", label: { el: "Αρχείο", en: "File" } },
  ],
};

/** Minimal valid core of a document; `vertical` and `practice` come from `doctorDoc` (or a test's own). */
const core = {
  schemaVersion: 2,
  identity: { name: { el: "Δοκιμή", en: "Test" } },
  theme: {},
  contact: {
    phone: "+302100000000",
    address: { street: "Οδός 1", zip: "16345", area: "Ηλιούπολη", city: "Αθήνα", full: "Οδός 1 Ηλιούπολη 16345" },
  },
  presence: { google: "https://www.google.com/maps/place/x" },
  pages: [{ slug: "home", sections: [{ type: "doctor-hero" }] }],
};

/** The smallest valid `practice`: a name and a specialty, every list defaulted. */
const PRACTICE = {
  doctorName: { el: "Ιατρός", en: "Doctor" },
  specialty: { el: "Καρδιολόγος", en: "Cardiologist" },
};

/** A minimal valid doctor document. */
const doctorDoc = {
  ...core,
  vertical: "doctor",
  presence: { doctoranytime: "https://www.doctoranytime.gr/x" },
  practice: PRACTICE,
};

test("valid doctor content parses, defaults fill in", () => {
  const parsed = parseContent({ ...core, vertical: "doctor", practice: PRACTICE });
  assert.equal(parsed.vertical, "doctor");
  // .default() applied where omitted:
  assert.equal(parsed.presence.doctoranytime, null);
  assert.equal(parsed.rating, null);
  assert.deepEqual(parsed.practice.services, []);
  assert.equal(parsed.pages[0].enabled, true);
});

test("the schema accepts a doctor document", () => {
  const parsed = parseContent(doctorDoc);
  assert.equal(parsed.vertical, "doctor");
});

/*
 * A document of a vertical outside SUPPORTED_VERTICALS does not parse, and the first issue names `vertical` — the
 * field path the editor and the Worker's draft reader show.
 */
test("a document of an unsupported vertical does not parse: the error names vertical", () => {
  assert.deepEqual(SUPPORTED_VERTICALS, ["doctor"]);
  assert.equal(isSupportedVertical("doctor"), true);
  for (const value of ["observatory", "", "Doctor", null, 7]) assert.equal(isSupportedVertical(value), false, String(value));
  const other = { ...core, vertical: "observatory" };
  let failure: unknown = null;
  try {
    parseContent(other);
  } catch (err) {
    failure = err;
  }
  assert.ok(failure, "a document of an unsupported vertical must be refused");
  assert.equal(contentIssuePath(failure), "vertical");
});

test("a doctor document with no cv/expertise/icon keys at all still parses — defaults cover it", () => {
  const parsed = parseContent(doctorDoc);
  if (parsed.vertical === "doctor") {
    assert.deepEqual(parsed.practice.expertise, []);
    assert.deepEqual(parsed.practice.cv, {
      education: [],
      experience: [],
      collaborations: [],
      memberships: [],
      publications: [],
    });
  }
});

test("a filled CvEntry round-trips through DoctorPractice.cv", () => {
  const parsed = parseContent({
    ...doctorDoc,
    practice: {
      ...doctorDoc.practice,
      services: [
        {
          slug: "cystoscopy",
          name: { el: "Κυστεοσκόπηση", en: "Cystoscopy" },
          description: { el: "…", en: "…" },
          icon: "content/media/services/cystoscopy.svg",
        },
      ],
      expertise: [{ el: "Ουρολογία", en: "Urology" }],
      cv: {
        education: [
          {
            title: { el: "Ιατρική Σχολή", en: "Medical School" },
            subtitle: { el: "ΕΚΠΑ", en: "NKUA" },
            period: { el: "2010-2016", en: "2010-2016" },
          },
        ],
      },
    },
  });
  if (parsed.vertical === "doctor") {
    assert.equal(parsed.practice.services[0].icon, "content/media/services/cystoscopy.svg");
    assert.equal(parsed.practice.expertise[0].el, "Ουρολογία");
    assert.equal(parsed.practice.cv.education[0].title.en, "Medical School");
    assert.equal(parsed.practice.cv.education[0].subtitle?.en, "NKUA");
    // groups not provided default independently to []
    assert.deepEqual(parsed.practice.cv.publications, []);
  }
});

test("narrowToDoctor returns a doctor document itself, not a copy", () => {
  const doctor = parseContent(doctorDoc);
  assert.equal(narrowToDoctor(doctor, "src/lib/readers.ts getPractice()"), doctor);
});

/*
 * The message IS the deliverable: a document of another vertical (only a cast reaches it today) is refused
 * with a sentence that names the vertical, the calling module and content.json, never a TypeError deep inside a
 * reader. No behaviour test can reach a site nobody has built, so the text gets its own test.
 */
test("narrowToDoctor's error names the vertical, the calling module and content.json", () => {
  const other = { ...parseContent(doctorDoc), vertical: "clinic" } as unknown as Content;
  assert.throws(
    () => narrowToDoctor(other, "src/lib/readers.ts getPractice()"),
    (err: Error) =>
      err.message.includes('"clinic"') &&
      err.message.includes("src/lib/readers.ts getPractice()") &&
      err.message.includes("content/content.json") &&
      err.message.includes("practice.*"),
  );
});

/*
 * src/lib/content.ts is deliberately the vertical-neutral half of the spine: it
 * reads only coreShape fields, so it stays hand-syncable to a doctor fork. A
 * future reader may see it using parseContent while shop.ts/readers.ts use
 * a narrower and 'fix' the inconsistency. A docblock cannot fail; this can.
 */
test("src/lib/content.ts stays vertical-neutral", () => {
  const src = readFileSync(resolve(process.cwd(), "src/lib/content.ts"), "utf8");
  // Comments stripped first: a docblock may name a narrower to explain why the
  // file does not call it, and a bare substring scan would trip on it.
  const code = src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "");
  assert.ok(
    !code.includes("narrowTo"),
    "src/lib/content.ts must keep the un-narrowed Content union — see its docblock",
  );
});

test("rejects a doc with no vertical discriminant", () => {
  assert.throws(() => parseContent({ ...core }));
});

test("rejects a malformed rating (average out of range)", () => {
  assert.throws(() =>
    parseContent({
      ...core,
      vertical: "doctor",
      rating: { average: 9, count: 10, asOf: "2026-07-21" },
      practice: PRACTICE,
    }),
  );
});

test("rejects a non-URL presence link", () => {
  assert.throws(() =>
    parseContent({
      ...core,
      vertical: "doctor",
      presence: { google: "not-a-url" },
      practice: PRACTICE,
    }),
  );
});

test("a synced $ref section resolves against a top-level blocks entry", () => {
  const parsed = parseContent({
    ...core,
    vertical: "doctor",
    blocks: { hero1: { type: "doctor-hero", props: { title: "Shared" } } },
    pages: [{ slug: "home", sections: [{ $ref: "hero1", mode: "synced" }] }],
    practice: PRACTICE,
  });
  if (parsed.vertical === "doctor") {
    const section = parsed.pages[0].sections[0];
    assert.ok("$ref" in section && section.$ref === "hero1");
    assert.equal(parsed.blocks.hero1.props.title, "Shared");
  }
});

test("a copy $ref section keeps its own independent props", () => {
  const parsed = parseContent({
    ...core,
    vertical: "doctor",
    blocks: { hero1: { type: "doctor-hero", props: { title: "Shared" } } },
    pages: [
      {
        slug: "home",
        sections: [{ $ref: "hero1", mode: "copy", props: { title: "Overridden" } }],
      },
    ],
    practice: PRACTICE,
  });
  if (parsed.vertical === "doctor") {
    const section = parsed.pages[0].sections[0];
    assert.ok("$ref" in section && section.props?.title === "Overridden");
    // the block itself is untouched — "copy" diverges, it doesn't mutate the source
    assert.equal(parsed.blocks.hero1.props.title, "Shared");
  }
});

test("a $ref pointing at a missing blocks key fails ContentSchema.parse", () => {
  assert.throws(
    () =>
      parseContent({
        ...core,
        vertical: "doctor",
        pages: [{ slug: "home", sections: [{ $ref: "nope", mode: "synced" }] }],
        practice: PRACTICE,
      }),
    (err: Error) => err.message.includes("nope") && err.message.includes("blocks"),
  );
});

test("unassigned defaults to [] when the key is absent", () => {
  const parsed = parseContent({
    ...core,
    vertical: "doctor",
    practice: PRACTICE,
  });
  if (parsed.vertical === "doctor") {
    assert.deepEqual(parsed.unassigned, []);
  }
});

test("unassigned accepts a mix of both SectionEntry shapes", () => {
  const parsed = parseContent({
    ...core,
    vertical: "doctor",
    blocks: { hero1: { type: "doctor-hero", props: { title: "Shared" } } },
    unassigned: [
      { type: "story", props: { body: "Orphaned inline section" } },
      { $ref: "hero1", mode: "synced" },
    ],
    practice: PRACTICE,
  });
  if (parsed.vertical === "doctor") {
    assert.equal(parsed.unassigned.length, 2);
    const [inline, ref] = parsed.unassigned;
    assert.ok("type" in inline && inline.type === "story");
    assert.ok("$ref" in ref && ref.$ref === "hero1");
  }
});

test("a freeform section's elements parse against FreeformElement/ElementLayout", () => {
  const elements = [
    {
      id: "el-1",
      type: "text",
      props: { text: "Hello" },
      layout: { mobile: { order: -1 } },
    },
    { id: "el-2", type: "image", props: { src: "content/media/a.jpg" } },
    { id: "el-3", type: "button", props: { label: "Click" } },
  ];
  const parsed = elements.map((el) => FreeformElement.parse(el));
  assert.equal(parsed.length, 3);
  // Only a mobile override was given — desktop/tablet default to null, and the
  // `order` override changes visual order at that breakpoint only. It does not
  // touch (and cannot touch) `elements`' own order above, which is what a
  // screen reader or crawler actually reads.
  assert.equal(parsed[0].layout.desktop, null);
  assert.equal(parsed[0].layout.tablet, null);
  assert.equal(parsed[0].layout.mobile?.order, -1);
  // no `layout` at all defaults to an all-null ElementLayout (plus the
  // all-"none" animations default, plan 15 task 12), not a throw
  const defaultAnimations = { hover: "none", entrance: "none", scroll: "none" };
  assert.deepEqual(parsed[1].layout, { desktop: null, tablet: null, mobile: null, animations: defaultAnimations });
  assert.deepEqual(parsed[2].layout, { desktop: null, tablet: null, mobile: null, animations: defaultAnimations });
  // modalBlockId defaults null — meaningful only for button/link elements
  assert.equal(parsed[1].modalBlockId, null);
});

test("ElementLayout.animations defaults to all-none and accepts a fixed preset per axis (plan 15 task 12)", () => {
  const el = FreeformElement.parse({
    id: "el-cta",
    type: "button",
    props: { label: "Κράτηση" },
    layout: { animations: { hover: "lift", entrance: "slide-up", scroll: "fade-in" } },
    modalBlockId: "booking-modal",
  });
  assert.deepEqual(el.layout.animations, { hover: "lift", entrance: "slide-up", scroll: "fade-in" });
  assert.equal(el.modalBlockId, "booking-modal");
});

test("ElementLayout.animations rejects a value outside the fixed preset list", () => {
  assert.throws(() =>
    FreeformElement.parse({
      id: "el-cta",
      type: "button",
      layout: { animations: { hover: "spin" } },
    }),
  );
});

test("a hidden block (a popup/modal, plan 15 task 12) parses and defaults hidden to false otherwise", () => {
  const parsed = parseContent({
    ...core,
    vertical: "doctor",
    blocks: {
      "booking-modal": { type: "cal-booking", props: {}, hidden: true },
      "shared-footer": { type: "order-cta", props: {} },
    },
    practice: PRACTICE,
  });
  if (parsed.vertical === "doctor") {
    assert.equal(parsed.blocks["booking-modal"].hidden, true);
    assert.equal(parsed.blocks["shared-footer"].hidden, false);
  }
});

test("pages[].behaviors (removed by RS-AUD-20): a stored object is dropped on parse and not reported as a lost key", () => {
  const raw = {
    ...core,
    vertical: "doctor",
    pages: [{ slug: "home", sections: [{ type: "doctor-hero" }], behaviors: { stickyHeader: true, anchorNav: true } }],
    practice: PRACTICE,
  };
  const parsed = parseContent(raw);
  assert.ok(!("behaviors" in parsed.pages[0]), "the stored behaviors are gone after parse");
  assert.deepEqual(findDroppedKeys(raw, parsed), ["pages[].behaviors"], "without the ignore the stored object is the one key lost");
  assert.deepEqual(findDroppedKeys(raw, parsed, { ignore: DROPPED_KEYS_IGNORE }), []);
});

test('IconRef accepts "<setName>:<icon-id>" and null', () => {
  assert.equal(IconRef.parse("lucide:phone"), "lucide:phone");
  assert.equal(IconRef.parse("lucide:alert-circle"), "lucide:alert-circle");
  assert.equal(IconRef.parse(null), null);
});

test("IconRef rejects a bare icon id with no set namespace", () => {
  assert.throws(() => IconRef.parse("phone"));
});

test('the "lucide:<icon-id>" convention resolves against a real lucide-react export', async () => {
  // Proves the documented resolution algorithm (docs/developer/CONTENT-SCHEMA/'s
  // "Icon references" section) actually works against the installed
  // package, not just that IconRef's regex accepts the string shape.
  // Kebab-case icon-id -> PascalCase component name -> named export lookup.
  const lucide = await import("lucide-react");
  const toPascalCase = (kebab: string) =>
    kebab.split("-").map((s) => s[0].toUpperCase() + s.slice(1)).join("");

  const ref = IconRef.parse("lucide:phone");
  const [setName, iconId] = ref!.split(":");
  assert.equal(setName, "lucide");
  const Component = (lucide as unknown as Record<string, unknown>)[toPascalCase(iconId)];
  assert.ok(Component, `lucide-react has no export named "${toPascalCase(iconId)}"`);
});

test("theme.fonts and theme.textStyles parse, keyed by role/name", () => {
  const parsed = parseContent({
    ...core,
    vertical: "doctor",
    theme: {
      tokens: { "--foreground": { light: "#111111", dark: "#eeeeee" } },
      fonts: {
        heading: { family: "Playfair Display", source: "google", fallback: "serif" },
        body: { family: "Inter", source: "google", fallback: "sans-serif" },
      },
      textStyles: {
        heading1: {
          fontRef: "heading",
          sizeRem: { desktop: 3.5, tablet: 2.75, mobile: 2.25 },
          weight: 700,
          lineHeight: 1.1,
          colorToken: "--foreground",
        },
        body: {
          fontRef: "body",
          sizeRem: { desktop: 1, tablet: 1, mobile: 1 },
          weight: 400,
          lineHeight: 1.5,
          colorToken: "--foreground",
        },
      },
    },
    practice: PRACTICE,
  });
  if (parsed.vertical === "doctor") {
    assert.equal(Object.keys(parsed.theme.fonts).length, 2);
    assert.equal(Object.keys(parsed.theme.textStyles).length, 2);
    assert.equal(parsed.theme.textStyles.heading1.fontRef, "heading");
    // letterSpacing was omitted — defaults to 0, not a throw.
    assert.equal(parsed.theme.textStyles.heading1.letterSpacing, 0);
  }
});

test("a textStyle referencing a nonexistent colorToken fails the whole parse", () => {
  assert.throws(
    () =>
      parseContent({
        ...core,
        vertical: "doctor",
        theme: {
          tokens: { "--foreground": { light: "#111111", dark: "#eeeeee" } },
          textStyles: {
            heading1: {
              fontRef: "heading",
              sizeRem: { desktop: 3.5, tablet: 2.75, mobile: 2.25 },
              weight: 700,
              lineHeight: 1.1,
              colorToken: "--does-not-exist",
            },
          },
        },
        practice: PRACTICE,
      }),
    (err: Error) =>
      err.message.includes("--does-not-exist") &&
      err.message.includes("theme") &&
      err.message.includes("textStyles"),
  );
});

test("theme.tokens rejects a bare-string value now that every entry must be a {light, dark} pair", () => {
  assert.throws(() =>
    parseContent({
      ...core,
      vertical: "doctor",
      // Legacy (pre-p14-06) bare-string shape — parseContent takes `unknown`,
      // so this is a runtime rejection, not a compile-time one.
      theme: { tokens: { "--foreground": "#111111" } },
      practice: PRACTICE,
    }),
  );
});

test("a document combining a $ref block, a per-breakpoint free-offset element, and light/dark tokens parses together", () => {
  const parsed = parseContent({
    ...core,
    vertical: "doctor",
    theme: {
      tokens: { "--accent": { light: "#c9a25f", dark: "#e8c987" } },
    },
    blocks: {
      hero1: {
        type: "hero",
        props: {
          elements: [
            {
              id: "el-1",
              type: "text",
              props: { text: "Hello" },
              layout: { mobile: { order: -1 }, desktop: { x: 12, y: 4 } },
            },
          ],
        },
      },
    },
    pages: [{ slug: "home", sections: [{ $ref: "hero1", mode: "synced" }] }],
    practice: PRACTICE,
  });
  if (parsed.vertical !== "doctor") throw new Error("unreachable");
  assert.equal(parsed.theme.tokens["--accent"].dark, "#e8c987");
  const [section] = parsed.pages[0].sections;
  assert.ok("$ref" in section && section.$ref === "hero1");
  const elements = (parsed.blocks.hero1.props as { elements: unknown[] }).elements;
  const element = FreeformElement.parse((elements as Record<string, unknown>[])[0]);
  assert.equal(element.layout.mobile?.order, -1);
  assert.equal(element.layout.desktop?.x, 12);
});

test("theme.fonts and theme.textStyles default to {} when absent", () => {
  const parsed = parseContent({
    ...core,
    vertical: "doctor",
    practice: PRACTICE,
  });
  if (parsed.vertical === "doctor") {
    assert.deepEqual(parsed.theme.fonts, {});
    assert.deepEqual(parsed.theme.textStyles, {});
  }
});

/*
 * Typography (engine-doctor-parity spec §3.1, §3.2): the doctor fork's type is
 * Manrope 300/400/700, `html { font-size: 106.25% }`, body 300 and h1–h3 700 —
 * weight-only rules. So a text style may set weight alone, a font may list its
 * weights, and the theme has a base font size. All additive.
 */
const themeDoc = (theme: unknown) => ({
  ...core,
  vertical: "doctor",
  theme,
  practice: PRACTICE,
});

test("a weight-only textStyle parses and stays weight-only — no size, line height or colour appears", () => {
  const parsed = parseContent(
    themeDoc({
      fonts: { heading: { family: "Manrope", source: "google", fallback: "sans-serif" } },
      textStyles: { heading1: { fontRef: "heading", weight: 700 } },
    }),
  );
  const style = parsed.theme.textStyles.heading1;
  assert.equal(style.fontRef, "heading");
  assert.equal(style.weight, 700);
  assert.equal(style.sizeRem, undefined);
  assert.equal(style.lineHeight, undefined);
  assert.equal(style.colorToken, undefined);
  // letterSpacing keeps its default; nothing else is invented for the style.
  assert.deepEqual(Object.keys(style).sort(), ["fontRef", "letterSpacing", "weight"]);
  assert.equal(style.letterSpacing, 0);
});

test("a fully specified textStyle still parses, and sizeRem stays all-or-nothing", () => {
  const full = parseContent(
    themeDoc({
      tokens: { "--foreground": { light: "#111111", dark: "#eeeeee" } },
      textStyles: {
        kicker: {
          fontRef: "body",
          sizeRem: { desktop: 0.75, tablet: 0.75, mobile: 0.75 },
          weight: 500,
          lineHeight: 1.2,
          colorToken: "--foreground",
        },
      },
    }),
  );
  assert.deepEqual(full.theme.textStyles.kicker.sizeRem, { desktop: 0.75, tablet: 0.75, mobile: 0.75 });
  assert.equal(full.theme.textStyles.kicker.lineHeight, 1.2);
  assert.equal(full.theme.textStyles.kicker.colorToken, "--foreground");

  // A size is either absent or has every breakpoint.
  assert.throws(() =>
    parseContent(
      themeDoc({ textStyles: { kicker: { fontRef: "body", weight: 500, sizeRem: { desktop: 0.75 } } } }),
    ),
  );
  // weight and fontRef stay required.
  assert.throws(() => parseContent(themeDoc({ textStyles: { body: { fontRef: "body" } } })));
  assert.throws(() => parseContent(themeDoc({ textStyles: { body: { weight: 400 } } })));
});

test("an absent colorToken has nothing to resolve, a named one still must resolve", () => {
  // No tokens at all, and a style that names none: fine.
  assert.doesNotThrow(() =>
    parseContent(themeDoc({ textStyles: { body: { fontRef: "body", weight: 300 } } })),
  );
  // A weight-only style that does name a colour is held to the same rule as a full one.
  assert.throws(
    () =>
      parseContent(
        themeDoc({
          tokens: { "--foreground": { light: "#111111", dark: "#eeeeee" } },
          textStyles: { heading1: { fontRef: "heading", weight: 700, colorToken: "--does-not-exist" } },
        }),
      ),
    (err: Error) =>
      err.message.includes("--does-not-exist") &&
      err.message.includes("textStyles") &&
      err.message.includes("colorToken"),
  );
});

test("theme.fonts[].weights defaults to [] and takes the listed integer weights", () => {
  const parsed = parseContent(
    themeDoc({
      fonts: {
        heading: { family: "Manrope", source: "google", fallback: "sans-serif", weights: [300, 400, 700] },
        body: { family: "Inter", source: "google", fallback: "sans-serif" },
      },
    }),
  );
  assert.deepEqual(parsed.theme.fonts.heading.weights, [300, 400, 700]);
  assert.deepEqual(parsed.theme.fonts.body.weights, []);

  for (const weights of [[400.5], ["bold"]]) {
    assert.throws(
      () =>
        parseContent(
          themeDoc({ fonts: { body: { family: "Inter", source: "google", fallback: "sans-serif", weights } } }),
        ),
      (err: Error) => err.message.includes("weights"),
    );
  }
});

test("theme.baseFontSize takes a positive percentage and defaults to null (the browser default)", () => {
  assert.equal(parseContent(themeDoc({ baseFontSize: 106.25 })).theme.baseFontSize, 106.25);
  assert.equal(parseContent(themeDoc({})).theme.baseFontSize, null);
  assert.equal(parseContent(themeDoc({ baseFontSize: null })).theme.baseFontSize, null);
  for (const bad of [0, -100, "106%"]) {
    assert.throws(
      () => parseContent(themeDoc({ baseFontSize: bad })),
      (err: Error) => err.message.includes("baseFontSize"),
    );
  }
});

test("theme.letterCase (plan 49): absent stays absent, each group takes upper or normal, anything else is refused", () => {
  const absent = parseContent(themeDoc({})).theme;
  assert.equal(absent.letterCase, undefined);
  assert.ok(!Object.hasOwn(absent, "letterCase"), "an older document gains no key, so its saved bytes do not change");
  for (const group of ["titles", "menu", "buttons", "labels"]) {
    for (const value of ["upper", "normal"]) {
      assert.deepEqual(parseContent(themeDoc({ letterCase: { [group]: value } })).theme.letterCase, { [group]: value });
    }
  }
  assert.deepEqual(parseContent(themeDoc({ letterCase: {} })).theme.letterCase, {});
  for (const bad of [{ titles: "lower" }, { menu: true }, { labels: null }, "normal"]) {
    assert.throws(
      () => parseContent(themeDoc({ letterCase: bad })),
      (err: Error) => err.message.includes("letterCase"),
    );
  }
});

test("theme.reading (RS-UI-S27): absent stays absent, 'comfortable' survives, anything else is refused", () => {
  const absent = parseContent(themeDoc({})).theme;
  assert.equal(absent.reading, undefined);
  assert.ok(!Object.hasOwn(absent, "reading"), "an older document gains no key, so its saved bytes do not change");
  assert.equal(parseContent(themeDoc({ reading: "comfortable" })).theme.reading, "comfortable");
  for (const bad of ["default", "large", true, null, {}]) {
    assert.throws(
      () => parseContent(themeDoc({ reading: bad })),
      (err: Error) => err.message.includes("reading"),
    );
  }
});

test("theme.shape (DRK1112): absent stays absent, each choice takes its keywords, anything else is refused", () => {
  const absent = parseContent(themeDoc({})).theme;
  assert.equal(absent.shape, undefined);
  assert.ok(!Object.hasOwn(absent, "shape"), "an older document gains no key, so its saved bytes do not change");
  const choices = { corners: ["square", "standard", "soft", "round"], buttons: ["pill", "rounded"], menuBar: ["bar", "floating"] };
  for (const [key, values] of Object.entries(choices)) {
    for (const value of values) assert.deepEqual(parseContent(themeDoc({ shape: { [key]: value } })).theme.shape, { [key]: value });
  }
  assert.deepEqual(parseContent(themeDoc({ shape: {} })).theme.shape, {});
  assert.deepEqual(parseContent(themeDoc({ shape: { corners: "round", buttons: "rounded", menuBar: "floating" } })).theme.shape, { corners: "round", buttons: "rounded", menuBar: "floating" });
  for (const bad of [{ corners: "oval" }, { corners: "Round" }, { buttons: "square" }, { menuBar: "sticky" }, { menuBar: true }, { corners: null }, "round", []]) {
    assert.throws(
      () => parseContent(themeDoc({ shape: bad })),
      (err: Error) => err.message.includes("shape"),
      JSON.stringify(bad),
    );
  }
});

test("theme.motion (DRK1112): absent stays absent, the level takes off, calm or lively, anything else is refused", () => {
  const absent = parseContent(themeDoc({})).theme;
  assert.equal(absent.motion, undefined);
  assert.ok(!Object.hasOwn(absent, "motion"), "an older document gains no key, so its saved bytes do not change");
  for (const level of ["off", "calm", "lively"]) assert.deepEqual(parseContent(themeDoc({ motion: { level } })).theme.motion, { level });
  assert.deepEqual(parseContent(themeDoc({ motion: {} })).theme.motion, {});
  for (const bad of [{ level: "wild" }, { level: "Calm" }, { level: true }, { level: null }, "calm", []]) {
    assert.throws(
      () => parseContent(themeDoc({ motion: bad })),
      (err: Error) => err.message.includes("motion"),
      JSON.stringify(bad),
    );
  }
});

test("a section's motion (DRK1112): absent stays absent, only «off» is a value, anything else is refused", () => {
  const withSection = (extra: Record<string, unknown>) => ({
    ...core,
    vertical: "doctor",
    practice: PRACTICE,
    pages: [{ slug: "home", sections: [{ type: "prose", props: { body: "x" }, ...extra }] }],
  });
  const plain = parseContent(withSection({}));
  const plainSection = plain.pages[0].sections[0];
  assert.ok(!Object.hasOwn(plainSection, "motion"), "a section that never set it gains no key");
  const off = parseContent(withSection({ motion: "off" })).pages[0].sections[0];
  assert.equal("motion" in off ? off.motion : undefined, "off");
  for (const bad of ["on", "calm", "Off", true, null, 0]) {
    assert.throws(() => parseContent(withSection({ motion: bad })), (err: Error) => err.message.includes("motion"), JSON.stringify(bad));
  }
});

test("a document without the new look keys parses, saves and re-parses byte for byte the same (DRK1112)", () => {
  const texts = [
    readFileSync(resolve(import.meta.dirname, "../../content/examples/doctor.content.json"), "utf8"),
    readFileSync(resolve(import.meta.dirname, "test-fixtures/dr-deigmatias/content.json"), "utf8"),
  ];
  for (const text of texts) {
    const parsed = parseContent(JSON.parse(text));
    assert.ok(!Object.hasOwn(parsed.theme, "shape") && !Object.hasOwn(parsed.theme, "motion"), "the theme gains neither key");
    for (const page of parsed.pages) for (const section of page.sections) assert.ok(!Object.hasOwn(section, "motion"), "no section gains the key");
    const saved = JSON.stringify(parsed);
    assert.equal(JSON.stringify(parseContent(JSON.parse(saved))), saved, "a second save is the first one's bytes");
    assert.deepEqual(findDroppedKeys(JSON.parse(text), parsed, { ignore: DROPPED_KEYS_IGNORE }), [], "no key of the document is lost");
  }
});

test("identity.legal defaults to null when absent", () => {
  const parsed = parseContent({
    ...core,
    vertical: "doctor",
    practice: PRACTICE,
  });
  assert.equal(parsed.identity.legal, null);
});

test("identity.legal accepts a partial object — only the set fields carry over", () => {
  const parsed = parseContent({
    ...core,
    vertical: "doctor",
    identity: { ...core.identity, legal: { vatNumber: "123456789" } },
    practice: PRACTICE,
  });
  assert.deepEqual(parsed.identity.legal, {
    legalName: null,
    vatNumber: "123456789",
    doy: null,
    gemi: null,
    registeredAddress: null,
  });
});

test("identity.legal accepts a fully set object", () => {
  const parsed = parseContent({
    ...core,
    vertical: "doctor",
    identity: {
      ...core.identity,
      legal: {
        legalName: { el: "Εταιρεία ΑΕ", en: "Company SA" },
        vatNumber: "123456789",
        doy: "Α' Αθηνών",
        gemi: "001234567000",
        registeredAddress: "Οδός 1, Αθήνα",
      },
    },
    practice: PRACTICE,
  });
  assert.deepEqual(parsed.identity.legal, {
    legalName: { el: "Εταιρεία ΑΕ", en: "Company SA" },
    vatNumber: "123456789",
    doy: "Α' Αθηνών",
    gemi: "001234567000",
    registeredAddress: "Οδός 1, Αθήνα",
  });
});

test("a blog _index.json fixture parses against BlogIndex", () => {
  const index = [
    {
      slug: "first-post",
      title: { el: "Πρώτο άρθρο", en: "First post" },
      excerpt: { el: "…", en: "…" },
      status: "published",
      publishedAt: "2026-01-01",
      updatedAt: "2026-01-01",
    },
    {
      slug: "draft-post",
      title: { el: "Πρόχειρο", en: "" },
      excerpt: { el: "…", en: "" },
      status: "draft",
      updatedAt: "2026-02-01",
    },
  ];
  const parsed = BlogIndex.parse(index);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].tags.length, 0);
  assert.equal(parsed[1].publishedAt, null);
});

test("a matching post file parses against BlogPost, body as Section[]", () => {
  const post = BlogPost.parse({
    slug: "first-post",
    title: { el: "Πρώτο άρθρο", en: "First post" },
    excerpt: { el: "…", en: "…" },
    status: "published",
    publishedAt: "2026-01-01",
    updatedAt: "2026-01-01",
    body: [
      { type: "prose", props: { body: { el: "Ολόκληρο το κείμενο…", en: "Full text…" } } },
    ],
  });
  assert.equal(post.body.length, 1);
  assert.ok("type" in post.body[0] && post.body[0].type === "prose");
  assert.equal(post.seo, null);
});

test("a prose section parses identically inside a page's sections[] and a post's body — one shared shape", () => {
  const proseSection = {
    type: "prose",
    props: { heading: { el: "Τίτλος", en: "Heading" }, body: { el: "Παράγραφος 1", en: "Paragraph 1" } },
  };
  const asPageSection = parseContent({
    ...core,
    vertical: "doctor",
    pages: [{ slug: "home", sections: [proseSection] }],
    practice: PRACTICE,
  });
  const asPostBody = BlogPost.parse({
    slug: "first-post",
    title: { el: "…", en: "…" },
    excerpt: { el: "…", en: "…" },
    status: "published",
    updatedAt: "2026-01-01",
    body: [proseSection],
  });
  if (asPageSection.vertical === "doctor") {
    assert.deepEqual(asPageSection.pages[0].sections[0], asPostBody.body[0]);
  }
});

test("ContentSchema.parse with blog.enabled: true has zero knowledge of any post file", () => {
  // The whole point of the sibling-files design: content.json and content/blog/*
  // are independently loadable — turning the switch on parses with no post data
  // present at all.
  const parsed = parseContent({
    ...core,
    vertical: "doctor",
    blog: { enabled: true },
    practice: PRACTICE,
  });
  if (parsed.vertical === "doctor") {
    assert.equal(parsed.blog.enabled, true);
  }
});

test("a stored blog.postsPerPage is dropped on parse", () => {
  const parsed = parseContent({
    ...core,
    vertical: "doctor",
    blog: { enabled: true, postsPerPage: 5 },
    practice: PRACTICE,
  });
  if (parsed.vertical === "doctor") {
    assert.equal("postsPerPage" in parsed.blog, false);
  }
});

test("a media index entry and a file with no entry are both handled without error", () => {
  const index = MediaIndex.parse({
    "content/media/portrait.png": {
      alt: { el: "Ο ιατρός στο ιατρείο", en: "The doctor at the practice" },
      width: 1200,
      height: 800,
    },
    // a media path on disk with no entry at all is simply absent from the
    // record — MediaIndex doesn't require every known file to be a key.
  });
  assert.equal(index["content/media/portrait.png"].width, 1200);
  assert.equal(index["content/media/unindexed.jpg"], undefined);
});

test("MediaIndex rejects a negative width", () => {
  assert.throws(() =>
    MediaIndex.parse({
      "content/media/bad.jpg": { width: -1 },
    }),
  );
});

test("more than LIMITS.maxPages pages fails ContentSchema.parse, naming pages", () => {
  const pages = Array.from({ length: 101 }, (_, i) => ({ slug: `page-${i}` }));
  assert.throws(
    () =>
      parseContent({
        ...core,
        vertical: "doctor",
        pages,
        practice: PRACTICE,
      }),
    (err: Error) => err.message.includes("pages"),
  );
});

test("a page's seo accepts ogImage and rejects an extra canonical or noindex key", () => {
  const withOgImage = parseContent({
    ...core,
    vertical: "doctor",
    identity: { ...core.identity, logo: "content/media/logo.png" },
    pages: [
      {
        slug: "home",
        seo: {
          title: { el: "…", en: "…" },
          description: { el: "…", en: "…" },
          ogImage: "content/media/home-og.jpg",
        },
        sections: [],
      },
    ],
    practice: PRACTICE,
  });
  if (withOgImage.vertical === "doctor") {
    assert.equal(withOgImage.pages[0].seo?.ogImage, "content/media/home-og.jpg");
    assert.equal(withOgImage.identity.logo, "content/media/logo.png");
  }

  for (const scopeCreepKey of ["canonical", "noindex"]) {
    assert.throws(() =>
      parseContent({
        ...core,
        vertical: "doctor",
        pages: [
          {
            slug: "home",
            seo: {
              title: { el: "…", en: "…" },
              description: { el: "…", en: "…" },
              [scopeCreepKey]: true,
            },
            sections: [],
          },
        ],
        practice: PRACTICE,
      }),
    );
  }
});

test("resolveOgImage: a page's own ogImage wins, then identity.logo, then none", () => {
  assert.equal(resolveOgImage("page.jpg", "logo.jpg"), "page.jpg");
  assert.equal(resolveOgImage(null, "logo.jpg"), "logo.jpg");
  assert.equal(resolveOgImage(null, null), null);
  assert.equal(resolveOgImage(undefined, undefined), null);
});

test("identity.robotsExtra accepts Disallow/Allow/Crawl-delay lines and rejects anything else", () => {
  const parsed = parseContent({
    ...core,
    vertical: "doctor",
    identity: { ...core.identity, robotsExtra: ["Disallow: /staging/", "Crawl-delay: 5"] },
    practice: PRACTICE,
  });
  if (parsed.vertical === "doctor") {
    assert.deepEqual(parsed.identity.robotsExtra, ["Disallow: /staging/", "Crawl-delay: 5"]);
  }

  assert.throws(() =>
    parseContent({
      ...core,
      vertical: "doctor",
      identity: { ...core.identity, robotsExtra: ["Custom-thing: nope"] },
      practice: PRACTICE,
    }),
  );
});

test("AUD-03-a-003: identity.robotsExtra refuses an entry with a line break", () => {
  assert.throws(() =>
    parseContent({
      ...core,
      vertical: "doctor",
      identity: { ...core.identity, robotsExtra: ["Disallow: /x\nUser-agent: *"] },
      practice: PRACTICE,
    }),
  );
});

test("AUD-03-a-005: contact.coords refuses a latitude or longitude out of range and accepts Athens", () => {
  const withCoords = (coords: { lat: number; lng: number }) =>
    parseContent({ ...core, vertical: "doctor", contact: { ...core.contact, coords }, practice: PRACTICE });
  assert.throws(() => withCoords({ lat: 999, lng: 999 }));
  assert.throws(() => withCoords({ lat: 91, lng: 0 }));
  assert.throws(() => withCoords({ lat: 0, lng: -181 }));
  assert.doesNotThrow(() => withCoords({ lat: 37.98, lng: 23.72 }));
});

test("AUD-03-f-002: two pages with one address are refused", () => {
  const page = { slug: "about", sections: [{ type: "doctor-hero" }] };
  assert.throws(
    () => parseContent({ ...core, vertical: "doctor", practice: PRACTICE, pages: [page, { ...page }] }),
    /duplicate page slug/,
  );
});

test("contact.socials rejects a bare handle, naming the offending key", () => {
  assert.throws(
    () =>
      parseContent({
        ...core,
        vertical: "doctor",
        contact: { ...core.contact, socials: { instagram: "@handle" } },
        practice: PRACTICE,
      }),
    (err: Error) => err.message.includes("instagram"),
  );
});

test("contact.socials accepts a real URL, and null", () => {
  const parsed = parseContent({
    ...core,
    vertical: "doctor",
    contact: {
      ...core.contact,
      socials: { instagram: "https://instagram.com/x", facebook: null },
    },
    practice: PRACTICE,
  });
  if (parsed.vertical === "doctor") {
    assert.equal(parsed.contact.socials.instagram, "https://instagram.com/x");
    assert.equal(parsed.contact.socials.facebook, null);
    assert.equal(parsed.contact.socials.tiktok, null);
  }
});

// contact.socials spells its keys out (greppable, like the rest of the file); SOCIAL_PLATFORMS is the
// list the footer, the readers and the icons derive from. These hold the two together.

test("contact.socials has exactly the SOCIAL_PLATFORMS keys, every one defaulting to null", () => {
  const parsed = parseContent({
    ...core,
    vertical: "doctor",
    contact: { ...core.contact, socials: {} },
    practice: PRACTICE,
  });
  assert.deepEqual(
    Object.keys(parsed.contact.socials).sort(),
    SOCIAL_PLATFORMS.map((p) => p.key).sort(),
    "schema.ts and src/lib/socials.ts list different platforms",
  );
  assert.ok(Object.values(parsed.contact.socials).every((value) => value === null));
});

test("all eight contact.socials survive the parse — none is silently stripped", () => {
  const all = Object.fromEntries(SOCIAL_PLATFORMS.map(({ key }) => [key, `https://example.com/${key}`]));
  const parsed = parseContent({
    ...core,
    vertical: "doctor",
    contact: { ...core.contact, socials: all },
    practice: PRACTICE,
  });
  assert.deepEqual({ ...parsed.contact.socials }, all);
});

test("contact.socials.youtube rejects a bare handle, naming the key, like every other social", () => {
  assert.throws(
    () =>
      parseContent({
        ...core,
        vertical: "doctor",
        contact: { ...core.contact, socials: { youtube: "@handle" } },
        practice: PRACTICE,
      }),
    (err: Error) => err.message.includes("youtube"),
  );
});

test("a forms[] entry with one field of each FormFieldType parses via ContentSchema", () => {
  const parsed = parseContent({
    ...core,
    vertical: "doctor",
    forms: [ALL_FIELD_TYPES_FORM],
    practice: PRACTICE,
  });
  if (parsed.vertical === "doctor") {
    assert.equal(parsed.forms[0].fields.length, 8);
    const types = parsed.forms[0].fields.map((f) => f.type);
    assert.deepEqual(types, [
      "text",
      "email",
      "phone",
      "message",
      "dropdown",
      "checkbox",
      "date",
      "file",
    ]);
    assert.equal(parsed.forms[0].fields[4].options[0].id, "general");
    assert.equal(parsed.forms[0].submitLabel, null);
  }
});

test("forms defaults to [] and integrations.turnstile defaults to {siteKey: null} when absent", () => {
  const parsed = parseContent({
    ...core,
    vertical: "doctor",
    practice: PRACTICE,
  });
  if (parsed.vertical === "doctor") {
    assert.deepEqual(parsed.forms, []);
    assert.deepEqual(parsed.integrations.turnstile, { siteKey: null });
  }
});

test("integrations.formDelivery.recipient (RS-UX-FIX-06) is optional: absent in older content, an e-mail when given, never a malformed text", () => {
  const base = { ...core, vertical: "doctor", practice: PRACTICE };
  const old = parseContent(base);
  assert.equal("recipient" in old.integrations.formDelivery, false, "content without the field loads unchanged, the key is not invented");
  const given = parseContent({ ...base, integrations: { formDelivery: { enabled: true, recipient: "forms@iatreio.gr" } } });
  assert.equal(given.integrations.formDelivery.recipient, "forms@iatreio.gr");
  assert.equal(parseContent({ ...base, integrations: { formDelivery: { recipient: "" } } }).integrations.formDelivery.recipient, "", "empty is as lax as «Email επικοινωνίας»; every reader treats it as no recipient");
  for (const bad of ["forms", "forms@", "a b@iatreio.gr", null]) {
    assert.throws(() => parseContent({ ...base, integrations: { formDelivery: { recipient: bad } } }), Error, `${JSON.stringify(bad)} is refused`);
  }
});

test("integrations.formDelivery defaults to {enabled: false} when absent — fail closed, no version bump", () => {
  const parsed = parseContent({
    ...core,
    vertical: "doctor",
    practice: PRACTICE,
  });
  assert.equal(parsed.schemaVersion, 2, "additive: no version bump");
  assert.deepEqual(parsed.integrations.formDelivery, { enabled: false });

  // An `integrations` object that names other keys but not this one still defaults it off.
  const partial = parseContent({
    ...core,
    vertical: "doctor",
    integrations: { turnstile: { siteKey: "0x4AAA" } },
    practice: PRACTICE,
  });
  assert.deepEqual(partial.integrations.formDelivery, { enabled: false });
});

test("a set integrations.formDelivery.enabled round-trips, and only a real boolean is accepted", () => {
  const parsed = parseContent({
    ...core,
    vertical: "doctor",
    integrations: { formDelivery: { enabled: true } },
    practice: PRACTICE,
  });
  assert.equal(parsed.integrations.formDelivery.enabled, true);

  // `{}` still means off (the inner default), and a string is refused rather than coerced to on.
  const empty = parseContent({
    ...core,
    vertical: "doctor",
    integrations: { formDelivery: {} },
    practice: PRACTICE,
  });
  assert.equal(empty.integrations.formDelivery.enabled, false);
  assert.throws(() =>
    parseContent({
      ...core,
      vertical: "doctor",
      integrations: { formDelivery: { enabled: "true" } },
      practice: PRACTICE,
    }),
  );
});

test("integrations.analytics defaults to {enabled: true, beaconToken: null} when absent", () => {
  const parsed = parseContent({
    ...core,
    vertical: "doctor",
    practice: PRACTICE,
  });
  if (parsed.vertical === "doctor") {
    assert.deepEqual(parsed.integrations.analytics, { enabled: true, beaconToken: null });
  }
});

test("a set integrations.analytics parses as given", () => {
  const parsed = parseContent({
    ...core,
    vertical: "doctor",
    integrations: { analytics: { enabled: false, beaconToken: "abc123" } },
    practice: PRACTICE,
  });
  if (parsed.vertical === "doctor") {
    assert.deepEqual(parsed.integrations.analytics, { enabled: false, beaconToken: "abc123" });
  }
});

/*
 * The chrome fields (engine-doctor-parity spec §2.3, §1.5, §3.5, §3.6, §3.9):
 * `site`, `pages[].nav`, `contact.socials.linkedin`, `FeaturedReview.source`
 * and `identity.icons`. All additive and defaulted — no version bump — so every
 * document written before they existed keeps validating.
 *
 * The defaults are asserted key by key where later work adds sibling keys
 * (`site.header`, `pages[].nav`), so an additive default elsewhere never breaks
 * these tests; `site.footer`/`site.notFound` are closed shapes and deep-equal.
 */
const FEATURED_REVIEW = {
  author: "Μαρία Π.",
  stars: 5,
  text: "Άψογη εξυπηρέτηση!",
  originalDate: "2026-08-01",
  sourceUrl: "https://maps.google.com/review/1",
};

test("a document with no site, nav, icons, linkedin or review source parses to their defaults", () => {
  const parsed = parseContent({
    ...core,
    vertical: "doctor",
    rating: { average: 4.7, count: 12, asOf: "2026-08-01", featuredReviews: [FEATURED_REVIEW] },
    practice: PRACTICE,
  });
  assert.equal(parsed.schemaVersion, 2, "additive: no version bump");
  assert.equal(parsed.site.header.cta, null);
  assert.equal(parsed.site.header.showBrandLine, true);
  assert.deepEqual(parsed.site.header.groups, []);
  assert.equal(parsed.site.header.homeLink, false);
  assert.equal(parsed.site.header.mobileLayout, "start");
  assert.deepEqual(parsed.site.footer, {
    blurb: { el: "", en: "" },
    newsletter: null,
    showLocation: true,
    showRegistry: false,
    showUpdated: false,
    brandIcons: "off",
  });
  assert.deepEqual(parsed.site.notFound, {
    title: { el: "", en: "" },
    body: { el: "", en: "" },
  });
  assert.equal(parsed.pages[0].nav, null);
  assert.equal(parsed.identity.icons, null);
  assert.equal(parsed.contact.socials.linkedin, null);
  assert.equal(parsed.rating?.featuredReviews[0].source, null);
});

test("site is a coreShape field: a doctor document takes authored chrome copy and defaults whatever it omits", () => {
  const parsed = parseContent({
    ...doctorDoc,
    site: {
      header: {
        cta: { label: { el: "Ραντεβού", en: "Book" }, href: "https://www.doctoranytime.gr/x" },
        showBrandLine: false,
      },
      footer: {
        blurb: { el: "Ιατρείο στην Αθήνα." },
        newsletter: { title: { el: "Ενημέρωση" } },
        showLocation: false,
      },
      notFound: { title: { el: "Δεν βρέθηκε", en: "Not found" } },
    },
  });
  assert.equal(parsed.site.header.cta?.href, "https://www.doctoranytime.gr/x");
  assert.equal(parsed.site.header.cta?.label.en, "Book");
  assert.equal(parsed.site.header.showBrandLine, false);
  assert.equal(parsed.site.footer.blurb.el, "Ιατρείο στην Αθήνα.");
  assert.equal(parsed.site.footer.blurb.en, "", "en defaults like every Localized");
  // A newsletter block that names only a title is on, and its body is empty
  // (an empty field omits its element).
  assert.equal(parsed.site.footer.newsletter?.enabled, true);
  assert.equal(parsed.site.footer.newsletter?.title.el, "Ενημέρωση");
  assert.deepEqual(parsed.site.footer.newsletter?.body, { el: "", en: "" });
  assert.equal(parsed.site.footer.showLocation, false);
  assert.equal(parsed.site.notFound.title.en, "Not found");
  assert.deepEqual(parsed.site.notFound.body, { el: "", en: "" });
});

test("site.header.cta needs a destination, and site.footer.newsletter can be switched off without losing its copy", () => {
  assert.throws(
    () =>
      parseContent({
        ...doctorDoc,
        site: { header: { cta: { label: { el: "Ραντεβού" } } } },
      }),
    (err: Error) => err.message.includes("href"),
  );

  const off = parseContent({
    ...doctorDoc,
    site: {
      footer: {
        newsletter: { enabled: false, title: { el: "Ενημέρωση", en: "Updates" } },
      },
    },
  });
  assert.equal(off.site.footer.newsletter?.enabled, false);
  assert.equal(off.site.footer.newsletter?.title.en, "Updates");
});

test("contact.socials.linkedin and a review's source round-trip through parseContent — they are not stripped", () => {
  const parsed = parseContent({
    ...core,
    vertical: "doctor",
    contact: { ...core.contact, socials: { linkedin: "https://www.linkedin.com/in/x" } },
    rating: {
      average: 4.7,
      count: 12,
      asOf: "2026-08-01",
      featuredReviews: [{ ...FEATURED_REVIEW, source: "Google" }],
      candidates: [{ ...FEATURED_REVIEW, author: "Νίκος Κ.", source: "DoctorAnytime" }],
    },
    practice: PRACTICE,
  });
  assert.equal(parsed.contact.socials.linkedin, "https://www.linkedin.com/in/x");
  assert.equal(parsed.rating?.featuredReviews[0].source, "Google");
  assert.equal(parsed.rating?.candidates[0].source, "DoctorAnytime");
});

test("contact.socials.linkedin rejects a bare handle, like every other social", () => {
  assert.throws(
    () =>
      parseContent({
        ...core,
        vertical: "doctor",
        contact: { ...core.contact, socials: { linkedin: "in/handle" } },
        practice: PRACTICE,
      }),
    (err: Error) => err.message.includes("linkedin"),
  );
});

test("PageSeo stays strict: an unknown key inside pages[].seo is rejected — nav lives on the page, never in seo", () => {
  const seo = { title: { el: "…", en: "…" }, description: { el: "…", en: "…" } };
  for (const stray of [
    { nav: { label: { el: "Υπηρεσίες" }, order: 1, area: "header" } },
    { somethingNew: true },
  ]) {
    assert.throws(() =>
      parseContent({
        ...core,
        vertical: "doctor",
        pages: [{ slug: "home", seo: { ...seo, ...stray }, sections: [] }],
        practice: PRACTICE,
      }),
    );
  }
});

test("pages[].nav takes a label, an integer order and a header|legal area; a page without one is in no menu", () => {
  const parsed = parseContent({
    ...core,
    vertical: "doctor",
    pages: [
      { slug: "home", nav: { label: { el: "Αρχική", en: "Home" }, order: 0, area: "header" }, sections: [] },
      { slug: "privacy", nav: { label: { el: "Πολιτική Απορρήτου" }, order: 10, area: "legal" }, sections: [] },
      { slug: "services", sections: [] },
    ],
    practice: PRACTICE,
  });
  const [home, privacy, services] = parsed.pages;
  assert.equal(home.nav?.label.el, "Αρχική");
  assert.equal(home.nav?.label.en, "Home");
  assert.equal(home.nav?.order, 0);
  assert.equal(home.nav?.area, "header");
  assert.equal(privacy.nav?.area, "legal");
  assert.equal(privacy.nav?.label.en, "", "en defaults like every Localized");
  assert.equal(services.nav, null);
});

test("pages[].nav rejects an area outside header|legal, a fractional order and a missing label", () => {
  const nav = { label: { el: "Υπηρεσίες" }, order: 1, area: "header" };
  for (const bad of [
    { ...nav, area: "footer" },
    { ...nav, order: 1.5 },
    { order: 1, area: "header" },
  ]) {
    assert.throws(() =>
      parseContent({
        ...core,
        vertical: "doctor",
        pages: [{ slug: "services", nav: bad, sections: [] }],
        practice: PRACTICE,
      }),
    );
  }
});

test("identity.icons takes any subset of icon/appleIcon/favicon, and is null when absent", () => {
  const parsed = parseContent({
    ...core,
    vertical: "doctor",
    identity: {
      ...core.identity,
      icons: { icon: "content/media/icons/icon.svg", favicon: "content/media/icons/favicon.ico" },
    },
    practice: PRACTICE,
  });
  assert.deepEqual(parsed.identity.icons, {
    icon: "content/media/icons/icon.svg",
    appleIcon: null,
    favicon: "content/media/icons/favicon.ico",
  });
});

/** The document the build reads: the doctor example since 2026-09-30. */
const liveDocument = JSON.parse(readFileSync(resolve(process.cwd(), "content/content.json"), "utf8"));

test("the real content/content.json validates as a doctor document this build's render path can serve", () => {
  const parsed = ContentSchema.parse(liveDocument);
  assert.equal(parsed.vertical, "doctor");
  assert.doesNotThrow(() => narrowToDoctor(parsed, "src/lib/readers.ts getPractice()"));
});

test("content/examples/doctor.content.json validates as a doctor document", () => {
  const raw = JSON.parse(
    readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8"),
  );
  const parsed = ContentSchema.parse(raw);
  assert.equal(parsed.vertical, "doctor");
  if (parsed.vertical === "doctor") {
    assert.ok(parsed.practice.credentials.length >= 1);
    assert.ok(parsed.practice.services.length >= 1);
    assert.equal(parsed.practice.doctorName.el.length > 0, true);
    assert.equal(parsed.practice.doctorName.en.length > 0, true);
    // DoctorAnytime-only CTA case (plan 17 §2): no calcom username set.
    assert.equal(parsed.integrations.calcom.username, null);
  }
  assert.equal(parsed.presence.doctoranytime?.startsWith("https://"), true);
  assert.equal(parsed.presence.google?.startsWith("https://"), true);
  assert.equal(parsed.presence.googleMaps?.startsWith("https://"), true);
  assert.equal(parsed.presence.xrysosOdigos?.startsWith("https://"), true);
});

/*
 * The dropped-key check (`src/lib/dropped-keys.ts`, spec §2.5): a zod object
 * silently strips a key it does not declare, which is how
 * `contact.socials.linkedin` and `rating.featuredReviews[].source` went missing
 * from every document that carried them. Diffing the raw JSON against its
 * parsed form makes that loss a failing test instead.
 *
 * The one loss a document may legitimately show is `contact.hours[].times`
 * (the legacy single-range hours): `DayHours` turns it into `ranges` on
 * purpose. Neither example carries it today — both write `ranges` — so the
 * ignore below only guards a document that does; the next test proves the
 * check really sees it.
 */
test("parseContent drops no key from content/content.json or the doctor example", () => {
  for (const file of ["content/content.json", "content/examples/doctor.content.json"]) {
    const raw = JSON.parse(readFileSync(resolve(process.cwd(), file), "utf8"));
    assert.deepEqual(
      findDroppedKeys(raw, parseContent(raw), { ignore: ["contact.hours[].times"] }),
      [],
      `${file}: keys the schema strips`,
    );
  }
});

test("findDroppedKeys catches what the real schema strips: an unknown key, and the legacy hours[].times", () => {
  const raw = {
    ...core,
    vertical: "doctor",
    contact: {
      ...core.contact,
      socials: { instagram: "https://instagram.com/x", mastodon: "https://mastodon.social/@x" },
      hours: [{ day: "monday", open: true, times: "09:00-17:00" }],
    },
    somethingNew: { nested: true },
    practice: PRACTICE,
  };
  const parsed = parseContent(raw);
  assert.deepEqual(findDroppedKeys(raw, parsed), [
    "contact.socials.mastodon",
    "contact.hours[].times",
    "somethingNew",
  ]);
  // `times` is the deliberate one; the other two are the silent losses to catch.
  assert.deepEqual(findDroppedKeys(raw, parsed, { ignore: ["contact.hours[].times"] }), [
    "contact.socials.mastodon",
    "somethingNew",
  ]);
});

test("none of the chrome and typography fields is dropped by the parse — linkedin and review source used to be", () => {
  const raw = {
    ...core,
    vertical: "doctor",
    identity: {
      ...core.identity,
      icons: { icon: "content/media/icons/icon.svg", appleIcon: null, favicon: "content/media/icons/favicon.ico" },
    },
    theme: {
      baseFontSize: 106.25,
      tokens: { "--foreground": { light: "#111111", dark: "#eeeeee" } },
      fonts: {
        heading: { family: "Manrope", source: "google", url: null, fallback: "sans-serif", weights: [300, 400, 700] },
      },
      textStyles: {
        heading1: { fontRef: "heading", weight: 700 },
        kicker: {
          fontRef: "heading",
          sizeRem: { desktop: 0.75, tablet: 0.75, mobile: 0.75 },
          weight: 500,
          lineHeight: 1.2,
          letterSpacing: 0,
          colorToken: "--foreground",
        },
      },
    },
    contact: { ...core.contact, socials: { linkedin: "https://www.linkedin.com/in/x" } },
    rating: {
      average: 4.7,
      count: 12,
      asOf: "2026-08-01",
      featuredReviews: [{ ...FEATURED_REVIEW, source: "Google" }],
      candidates: [{ ...FEATURED_REVIEW, source: "DoctorAnytime" }],
    },
    site: {
      header: {
        cta: { label: { el: "Ραντεβού", en: "Book" }, href: "https://www.doctoranytime.gr/x" },
        showBrandLine: false,
      },
      footer: {
        blurb: { el: "Ιατρείο", en: "Clinic" },
        newsletter: { enabled: true, title: { el: "Ενημέρωση", en: "Updates" }, body: { el: "…", en: "…" } },
        showLocation: false,
      },
      notFound: { title: { el: "Δεν βρέθηκε", en: "Not found" }, body: { el: "…", en: "…" } },
    },
    pages: [
      { slug: "home", nav: { label: { el: "Αρχική", en: "Home" }, order: 0, area: "header" }, sections: [{ type: "doctor-hero" }] },
      { slug: "privacy", nav: { label: { el: "Απόρρητο", en: "Privacy" }, order: 1, area: "legal" }, sections: [] },
    ],
    practice: PRACTICE,
  };
  assert.deepEqual(findDroppedKeys(raw, parseContent(raw)), []);
});

test("a doctor document missing practice is rejected", () => {
  const raw = JSON.parse(
    readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8"),
  );
  delete raw.practice;
  assert.throws(() => ContentSchema.parse(raw));
});

/** A doctor document whose practice lists `services`. */
const withServices = (services: unknown[]) => ({ ...doctorDoc, practice: { ...PRACTICE, services } });

/** ZodError.message is the JSON dump of its issues, so quotes arrive escaped. */
const reports = (needle: string) => (error: Error) => {
  assert.match(error.message, /duplicate/);
  assert.ok(error.message.includes(needle), error.message);
  return true;
};
const service = (slug: string, name: string) => ({
  slug,
  name: { el: name, en: "" },
  description: { el: "", en: "" },
});

test("a duplicate service slug is rejected, not silently collapsed", () => {
  // Slugs are URL segments and React keys, so two services sharing one are a
  // single page to every consumer of the practice.
  assert.throws(
    () => parseContent(withServices([service("cystoscopy", "Κυστεοσκόπηση"), service("cystoscopy", "Κυστεοσκόπηση 2")])),
    reports('duplicate service slug \\"cystoscopy\\"'),
  );
});

test("distinct slugs still parse — the guard is not over-eager", () => {
  assert.doesNotThrow(() =>
    parseContent(withServices([service("cystoscopy", "Κυστεοσκόπηση"), service("consultation", "Εξέταση")])),
  );
});

// --- plan 36 WP0: the content-model additions -------------------------------------------------------

/** Every key plan 36 WP0 added, by where it lives — none may appear in a document that never set it. */
const PLAN_36_KEYS = {
  service: ["sections", "faq", "related", "reviewedAt"],
  practice: ["association", "medicalSpecialty"],
  cvEntry: ["url"],
  site: ["serviceNote"],
};

/** The plan-36 keys a parsed document carries, as `where.key` strings. */
function plan36KeysIn(content: ReturnType<typeof parseContent>): string[] {
  const found: string[] = [];
  const collect = (where: string, object: object, keys: string[]) => {
    for (const key of keys) if (key in object) found.push(`${where}.${key}`);
  };
  collect("site", content.site, PLAN_36_KEYS.site);
  if (content.vertical !== "doctor") return found;
  collect("practice", content.practice, PLAN_36_KEYS.practice);
  for (const service of content.practice.services) collect(`services.${service.slug}`, service, PLAN_36_KEYS.service);
  for (const entries of Object.values(content.practice.cv)) {
    for (const entry of entries) collect("cv", entry, PLAN_36_KEYS.cvEntry);
  }
  return found;
}

/** The editor's save: the parsed document, written the way the Worker writes `content/content.json`. */
const serialize = (raw: unknown) => `${JSON.stringify(parseContent(raw), null, 2)}\n`;

test("plan 36: parsing adds no new-field key a document did not set, and saving it again changes no byte", () => {
  // dr-deigmatias is a sibling checkout on the operator's machine (read only); CI has the engine's own files only.
  const deigmatias = resolve(process.cwd(), "../dr-deigmatias/content/content.json");
  const files = ["content/content.json", "content/examples/doctor.content.json", deigmatias].filter((file) => {
    try {
      readFileSync(resolve(process.cwd(), file));
      return true;
    } catch {
      return false;
    }
  });
  assert.ok(files.length >= 2);
  for (const file of files) {
    const raw = JSON.parse(readFileSync(resolve(process.cwd(), file), "utf8"));
    const parsed = parseContent(raw);
    // The sample may set a new field on purpose (e.g. its schema.org specialty); parsing must add none it lacks.
    const setInFile = plan36KeysIn(raw as ReturnType<typeof parseContent>);
    assert.deepEqual(plan36KeysIn(parsed), setInFile, `${file}: no plan-36 key is written into it`);
    const saved = serialize(raw);
    assert.equal(serialize(JSON.parse(saved)), saved, `${file}: a second save is byte for byte the first`);
  }
});

/** The doctor fixture with every plan-36 field set. */
const plan36Doc = {
  ...doctorDoc,
  site: { serviceNote: { el: "Ενημερωτικό κείμενο.", en: "For information only." } },
  practice: {
    ...doctorDoc.practice,
    association: { el: "Ιατρικός Σύλλογος Αθηνών", en: "Athens Medical Association" },
    medicalSpecialty: "Urologic",
    services: [
      {
        slug: "cystoscopy",
        name: { el: "Κυστεοσκόπηση", en: "Cystoscopy" },
        description: { el: "…", en: "…" },
        sections: [{ heading: { el: "Πώς γίνεται;", en: "How is it done?" }, text: { el: "Α\n\nΒ", en: "" } }],
        faq: [{ q: { el: "Πονάει;", en: "Does it hurt?" }, a: { el: "Όχι.", en: "No." } }],
        related: ["consultation"],
        reviewedAt: "2026-10-04",
      },
      { slug: "consultation", name: { el: "Επίσκεψη", en: "Consultation" }, description: { el: "…", en: "…" } },
    ],
    cv: {
      publications: [{ title: { el: "Άρθρο", en: "Article" }, url: "https://doi.org/10.1000/xyz123" }],
    },
  },
};

test("plan 36: every new field parses and is kept — none is stripped", () => {
  const parsed = parseContent(plan36Doc);
  assert.deepEqual(findDroppedKeys(plan36Doc, parsed), []);
  assert.deepEqual(plan36KeysIn(parsed).sort(), [
    "cv.url",
    "practice.association",
    "practice.medicalSpecialty",
    "services.cystoscopy.faq",
    "services.cystoscopy.related",
    "services.cystoscopy.reviewedAt",
    "services.cystoscopy.sections",
    "site.serviceNote",
  ]);
  // A null is a value the editor never writes, but hand-written content may: it reads as unset.
  const nulls = structuredClone(plan36Doc) as Record<string, any>;
  nulls.practice.association = null;
  nulls.practice.medicalSpecialty = null;
  nulls.practice.services[0].reviewedAt = null;
  nulls.practice.cv.publications[0].url = null;
  nulls.site.serviceNote = null;
  parseContent(nulls);
});

test("plan 36: the new fields refuse what the site could not use", () => {
  const refused = (what: string, change: (doc: Record<string, any>) => void) => {
    const doc = structuredClone(plan36Doc) as Record<string, any>;
    change(doc);
    assert.throws(() => parseContent(doc), Error, what);
  };
  refused("a date not written YYYY-MM-DD", (doc) => (doc.practice.services[0].reviewedAt = "04/10/2026"));
  refused("a date that is no calendar day", (doc) => (doc.practice.services[0].reviewedAt = "2026-02-30"));
  refused("a related entry that is no valid identifier", (doc) => (doc.practice.services[0].related = ["Κυστεοσκόπηση"]));
  refused("a specialty schema.org does not list", (doc) => (doc.practice.medicalSpecialty = "Orthopedic"));
  refused("a CV link without https://", (doc) => (doc.practice.cv.publications[0].url = "doi.org/10.1000/xyz123"));
  refused("a CV link with another scheme", (doc) => (doc.practice.cv.publications[0].url = "javascript:alert(1)"));
  refused("a page section with no heading", (doc) => (doc.practice.services[0].sections = [{ text: { el: "Α", en: "" } }]));
  refused("a question with no answer", (doc) => (doc.practice.services[0].faq = [{ q: { el: "Α;", en: "" } }]));
});
test("contact e-mail and phone, the domain and a form id refuse values that would make broken links", () => {
  const example = JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8"));
  const parsesWith = (change: (doc: Record<string, any>) => void) => {
    const doc = structuredClone(example) as Record<string, any>;
    change(doc);
    return ContentSchema.safeParse(doc).success;
  };
  assert.equal(parsesWith(() => undefined), true);
  assert.equal(parsesWith((doc) => (doc.contact.email = "not-an-email")), false);
  assert.equal(parsesWith((doc) => (doc.contact.phone = "abc-12")), false);
  assert.equal(parsesWith((doc) => (doc.contact.phone = "12")), false);
  assert.equal(parsesWith((doc) => (doc.identity.domain = "http:// bad domain")), false);
  assert.equal(parsesWith((doc) => (doc.forms[0].id = "Κακό id!!")), false);
  // Valid and empty values pass: a blank starter has no phone yet, and the editor writes null for an empty e-mail.
  assert.equal(parsesWith((doc) => (doc.contact.phone = "+30 (210) 123-4567")), true);
  assert.equal(parsesWith((doc) => (doc.contact.phone = "")), true);
  assert.equal(parsesWith((doc) => (doc.contact.email = null)), true);
  assert.equal(parsesWith((doc) => (doc.identity.domain = "dr-deigmatias.gsotiro.workers.dev")), true);
  assert.equal(parsesWith((doc) => (doc.forms[0].id = "form-lx3k2-1")), true);
});

test("a page's navLeft (the entry kept while it is out of the menu) parses; absent stays absent", () => {
  const entry = { label: { el: "Δοκιμή", en: "Test" }, order: 4, area: "header" as const, group: null };
  const withLeft = parseContent({ ...doctorDoc, pages: [{ slug: "about", nav: null, navLeft: entry, sections: [] }] });
  assert.deepEqual(withLeft.pages[0].navLeft, entry);
  const without = parseContent({ ...doctorDoc, pages: [{ slug: "about", nav: null, sections: [] }] });
  assert.equal("navLeft" in without.pages[0], false);
});
