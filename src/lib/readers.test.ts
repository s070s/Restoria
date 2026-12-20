import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import contentJson from "../../content/content.json";
import doctorExample from "../../content/examples/doctor.content.json";
import * as contentModule from "@/lib/content";
import { createReaders } from "@/lib/readers";
import { readingStyleSheet } from "@/lib/reading-style";
import { parseContent, type Content } from "@/lib/schema";
import * as shopModule from "@/lib/shop";
import type { Locale } from "@/lib/types";

const LOCALES: Locale[] = ["el", "en"];

/**
 * A second, independent parse of the checked-in document. Every binding the
 * two modules export (`content.ts`, `shop.ts`) and `content.ts`'s `builtReaders`
 * must agree with the factory fed the same JSON — that is what lets the
 * `/admin` preview trust `createReaders(draft, …)` to render the real page.
 */
const fresh = createReaders(parseContent(contentJson), { assertSample: true });

/** A deep copy of the checked-in document, optionally mutated. */
function clone(mutate: (doc: Content) => void = () => {}): Content {
  const doc = structuredClone(fresh.content);
  mutate(doc);
  return doc;
}

function page(doc: Content, slug: string) {
  const found = doc.pages.find((p) => p.slug === slug);
  if (!found) throw new Error(`fixture: no page "${slug}" in content.json`);
  return found;
}

// --- surface --------------------------------------------------------------------

test("Readers carries every getter the three modules export today, plus content, mediaUrl, the site-action getters SiteShell reads through readers (plan 34) and the preview's part-marks flag (plan 42 phase 4)", () => {
  assert.deepEqual(
    Object.keys(fresh).sort(),
    [
      "content",
      "mediaUrl",
      "mediaDimensions",
      "resolveSections",
      "getPage",
      "isPageEnabled",
      "getNav",
      "getContent",
      "getThemeStyleSheet",
      "getRating",
      "getVertical",
      "getPresence",
      "getSite",
      "getContact",
      "getHoursClosures",
      "getAnalyticsConfig",
      "getIntegrations",
      "getTurnstileSiteKey",
      "getFormDefinition",
      "getBlogSettings",
      "getBrand",
      "getIdentity",
      "getLocales",
      "getLegalIdentity",
      "getSeoSiteName",
      "getTestimonials",
      "getAnnouncement",
      "getSiteActions",
      "getMobileBar",
      "getContactFacts",
      "getPracticeSeo",
      "getPractice",
      "getServicePages",
      "getServiceRoutes",
      "getServicesContext",
      "getCalBookingHref",
      "getDoctorAnytimeBooking",
      "partMarks",
    ].sort(),
  );
});

// --- parity with the built bindings over content/content.json --------------------

function parity(label: string, built: () => unknown, injected: () => unknown) {
  test(`parity: ${label}`, () => {
    assert.deepEqual(injected(), built());
  });
}

parity("getContent()", () => contentModule.getContent(), () => fresh.getContent());
parity("readers.content is the injected document", () => contentModule.getContent(), () => fresh.content);
parity("getThemeStyleSheet()", () => contentModule.builtReaders.getThemeStyleSheet(), () => fresh.getThemeStyleSheet());
parity("getRating()", () => contentModule.builtReaders.getRating(), () => fresh.getRating());
parity("getVertical()", () => contentModule.getVertical(), () => fresh.getVertical());
parity("getPresence()", () => contentModule.getPresence(), () => fresh.getPresence());
parity("getContact()", () => contentModule.builtReaders.getContact(), () => fresh.getContact());
parity("getAnalyticsConfig()", () => contentModule.builtReaders.getAnalyticsConfig(), () => fresh.getAnalyticsConfig());
parity("getIntegrations()", () => contentModule.builtReaders.getIntegrations(), () => fresh.getIntegrations());
parity("getTurnstileSiteKey()", () => contentModule.builtReaders.getTurnstileSiteKey(), () => fresh.getTurnstileSiteKey());
parity("getBlogSettings()", () => contentModule.getBlogSettings(), () => fresh.getBlogSettings());
parity("getIdentity()", () => contentModule.getIdentity(), () => fresh.getIdentity());
parity("getContactFacts()", () => shopModule.getContactFacts(), () => fresh.getContactFacts());
parity('isPageEnabled("no-such-page")', () => contentModule.builtReaders.isPageEnabled("no-such-page"), () => fresh.isPageEnabled("no-such-page"));
parity('getPage("no-such-page", "el")', () => contentModule.getPage("no-such-page", "el"), () => fresh.getPage("no-such-page", "el"));

for (const slug of fresh.content.pages.map((p) => p.slug)) {
  parity(`isPageEnabled("${slug}")`, () => contentModule.builtReaders.isPageEnabled(slug), () => fresh.isPageEnabled(slug));
  for (const locale of LOCALES) {
    parity(`getPage("${slug}", "${locale}")`, () => contentModule.getPage(slug, locale), () => fresh.getPage(slug, locale));
  }
}

const homeSections = page(contentModule.getContent(), "home").sections;

for (const locale of LOCALES) {
  parity(`getBrand("${locale}")`, () => contentModule.getBrand(locale), () => fresh.getBrand(locale));
  parity(`getLegalIdentity("${locale}")`, () => contentModule.builtReaders.getLegalIdentity(locale), () => fresh.getLegalIdentity(locale));
  parity(`getSeoSiteName("${locale}")`, () => contentModule.getSeoSiteName(locale), () => fresh.getSeoSiteName(locale));
  parity(`getTestimonials("${locale}")`, () => contentModule.builtReaders.getTestimonials(locale), () => fresh.getTestimonials(locale));
  parity(`getAnnouncement("${locale}")`, () => contentModule.builtReaders.getAnnouncement(locale), () => fresh.getAnnouncement(locale));
  parity(`resolveSections(home, "${locale}")`, () => contentModule.resolveSections(homeSections, locale), () => fresh.resolveSections(homeSections, locale));
  parity(`getServicePages("${locale}")`, () => contentModule.builtReaders.getServicePages(locale), () => fresh.getServicePages(locale));
}

for (const path of ["content/media/portrait.png", "content/media/logo.svg", "", null, undefined, 7]) {
  parity(`mediaUrl(${JSON.stringify(path) ?? "undefined"})`, () => contentModule.mediaUrl(path), () => fresh.mediaUrl(path));
}

test("Owner 2026-11-22: the footer prints only a seat typed in; an empty seat stays empty and no legal block prints nothing", () => {
  const withLegal = (legal: Content["identity"]["legal"]) => createReaders(clone((doc) => { doc.identity.legal = legal; }), { assertSample: false });
  assert.ok(fresh.getContactFacts("el").address.full.length > 0, "the fixture has an office address, which must not become the seat");
  // No legal block at all (drk's case): no legal line in the footer.
  assert.equal(withLegal(null).getLegalIdentity("el"), null);
  assert.equal(withLegal(null).getLegalIdentity("en"), null);
  const blankSeat = { legalName: { el: "Ιατρείο ΙΚΕ", en: "" }, vatNumber: "123456789", doy: "Α' Αθηνών", gemi: null, registeredAddress: "  " };
  const blank = withLegal(blankSeat).getLegalIdentity("el");
  assert.equal(blank?.registeredAddress, null);
  assert.equal(blank?.vatNumber, "123456789");
  const own = withLegal({ ...blankSeat, registeredAddress: "Εγνατίας 10, Θεσσαλονίκη" }).getLegalIdentity("el");
  assert.equal(own?.registeredAddress, "Εγνατίας 10, Θεσσαλονίκη");
});

test("parity: the doctor getters agree bound and injected", () => {
  for (const [built, injected] of [
    [() => contentModule.builtReaders.getPractice("el"), () => fresh.getPractice("el")],
    [() => shopModule.getPracticeSeo("el"), () => fresh.getPracticeSeo("el")],
  ] as const) {
    assert.deepEqual(injected(), built());
  }
});

test("a doctor document: getPractice and getPracticeSeo read its practice", () => {
  const doctor = createReaders(
    parseContent(JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8"))),
    { assertSample: false },
  );
  assert.equal(doctor.getVertical(), "doctor");
  assert.equal(doctor.getPractice("en").specialty, "Urologist – Surgeon");
  assert.equal(doctor.getPractice("el").specialty, "Ουρολόγος – Χειρουργός");
  assert.equal(doctor.getPractice("el").services.length, 2);
  // Plan 36 WP1: the free-text specialty is the doctor's job title; schema.org's medicalSpecialty is the chosen value.
  // SEO-12: the CV's university and membership and the languages come along; the example's portrait is an SVG, so no image.
  assert.deepEqual(doctor.getPracticeSeo("en"), {
    medicalSpecialty: "Urologic",
    doctor: {
      name: "Dr. Ioannis Papadopoulos",
      jobTitle: "Urologist – Surgeon",
      alumniOf: ["University of Athens"],
      knowsLanguage: ["el", "en"],
      memberOf: ["Hellenic Urological Association"],
    },
  });
});

test("getPracticeSeo: the doctor's raster portrait, universities, languages and memberships; nothing empty (SEO-12)", () => {
  const document = JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8"));
  const aboutSection = document.pages.find((entry: { slug: string }) => entry.slug === "about").sections.find((entry: { type: string }) => entry.type === "about-doctor");
  aboutSection.props.portrait = "content/media/portrait.jpg";
  document.practice.cv.education = [
    { title: { el: "Πτυχίο", en: "Degree" }, subtitle: { el: "Α.Π.Θ.", en: "Aristotle University" }, period: null },
    { title: { el: "Διδακτορικό", en: "PhD" }, subtitle: null, period: null },
  ];
  document.practice.cv.memberships = [{ title: { el: "Εταιρεία", en: "" }, subtitle: null, period: null }];
  document.practice.languages = ["el", "en", " "];
  const gallery = document.pages.find((entry: { slug: string }) => entry.slug === "gallery").sections[0];
  gallery.props.photos[1].photo = "content/media/gallery/office.jpg"; // the first photo is an SVG placeholder: skipped
  const fullSeo = createReaders(parseContent(document), { assertSample: false }).getPracticeSeo("en");
  assert.equal(fullSeo.photoUrl, "/media/gallery/office.jpg", "the first raster gallery photo");
  const full = fullSeo.doctor;
  assert.equal(full?.portraitUrl, "/media/portrait.jpg");
  assert.deepEqual(full?.alumniOf, ["Aristotle University"], "an education entry without an institution adds none");
  assert.deepEqual(full?.knowsLanguage, ["el", "en"]);
  assert.deepEqual(full?.memberOf, ["Εταιρεία"], "an English title left empty shows the Greek one, as everywhere");

  const bare = structuredClone(document);
  bare.pages.find((entry: { slug: string }) => entry.slug === "about").sections.find((entry: { type: string }) => entry.type === "about-doctor").props.portrait = "content/media/portrait.svg";
  bare.practice.cv ={ education: [], experience: [], collaborations: [], memberships: [], publications: [] };
  bare.practice.languages = [];
  bare.pages.find((entry: { slug: string }) => entry.slug === "gallery").sections[0].props.photos[1].photo = "content/media/gallery/placeholder-2.svg";
  const bareSeo = createReaders(parseContent(bare), { assertSample: false }).getPracticeSeo("el");
  assert.deepEqual(Object.keys(bareSeo.doctor ?? {}).sort(), ["jobTitle", "name"]);
  assert.ok(!("photoUrl" in bareSeo), "no raster gallery photo, no photoUrl");
});

test("getPracticeSeo: the schema.org specialty as chosen, the doctor in the page's language (el fallback), no doctor without a name", () => {
  const document = JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8"));
  document.practice.medicalSpecialty = "Urologic";
  document.practice.doctorName = { el: "Δρ. Δοκιμή", en: "" };
  const seo = createReaders(parseContent(document), { assertSample: false }).getPracticeSeo("en");
  assert.equal(seo.medicalSpecialty, "Urologic");
  assert.equal(seo.doctor?.name, "Δρ. Δοκιμή");
  assert.equal(seo.doctor?.jobTitle, "Urologist – Surgeon");

  document.practice.doctorName = { el: " ", en: "" };
  document.practice.specialty = { el: "", en: "" };
  assert.equal(createReaders(parseContent(document), { assertSample: false }).getPracticeSeo("el").doctor, null);
});

// --- site chrome and socials ---------------------------------------------------------

test("getSite() hands over the injected document's own site chrome, as authored", () => {
  assert.equal(fresh.getSite(), fresh.content.site);

  const cta = { label: { el: "Ραντεβού", en: "Book" }, href: "https://www.doctoranytime.gr/x" };
  const readers = createReaders(
    clone((doc) => {
      doc.site.header.cta = cta;
      doc.site.footer.blurb = { el: "Ιατρείο", en: "Clinic" };
    }),
    { assertSample: false },
  );
  assert.deepEqual(readers.getSite().header.cta, cta);
  assert.equal(readers.getSite().footer.blurb.en, "Clinic");
  // Each reader set is bound to its own document.
  assert.notEqual(fresh.getSite().header.cta?.href, cta.href);
});

test("getContactFacts() carries contact.socials.linkedin (null when unset) — the footer's LinkedIn icon reads it from here", () => {
  const set = createReaders(
    clone((doc) => {
      doc.contact.socials.linkedin = "https://www.linkedin.com/in/x";
    }),
    { assertSample: false },
  );
  assert.equal(set.getContactFacts().social.linkedin, "https://www.linkedin.com/in/x");

  const unset = createReaders(
    clone((doc) => {
      doc.contact.socials.linkedin = null;
    }),
    { assertSample: false },
  );
  assert.equal(unset.getContactFacts().social.linkedin, null);
});

// --- forms -------------------------------------------------------------------------

test("getFormDefinition(id) returns the document's own forms[] entry as authored, and null for an id it does not declare", () => {
  // The checked-in document, whatever vertical it is: every form it declares resolves to itself...
  for (const form of fresh.content.forms) {
    assert.equal(fresh.getFormDefinition(form.id), form, form.id);
  }
  assert.equal(fresh.getFormDefinition("nope"), null);
  assert.equal(fresh.getFormDefinition(""), null);

  // ...and a document that declares a "contact" form hands it over, bilingual labels untouched.
  const contact = {
    id: "contact",
    name: { el: "Φόρμα επικοινωνίας", en: "Contact form" },
    fields: [
      { id: "name", type: "text" as const, label: { el: "Ονοματεπώνυμο", en: "Full name" }, required: true, placeholder: null, options: [] },
    ],
    submitLabel: null,
    successMessage: null,
  };
  const readers = createReaders(
    clone((doc) => {
      doc.forms = [contact];
    }),
    { assertSample: false },
  );
  assert.deepEqual(readers.getFormDefinition("contact"), contact);
  assert.deepEqual(readers.getFormDefinition("contact")?.fields[0].label, { el: "Ονοματεπώνυμο", en: "Full name" });
  assert.equal(readers.getFormDefinition("booking"), null, "an id this document does not declare");

  // Each reader set is bound to its own document.
  const empty = createReaders(
    clone((doc) => {
      doc.forms = [];
    }),
    { assertSample: false },
  );
  assert.equal(empty.getFormDefinition("contact"), null);
});

// --- $ref resolves against the injected content -----------------------------------

const sharedFaq: Content["blocks"][string] = {
  type: "faq",
  props: {
    items: [{ q: { el: "Ερώτηση;", en: "Question?" }, a: { el: "Απάντηση.", en: "Answer." } }],
  },
  hidden: false,
};

function refPage(sections: Content["pages"][number]["sections"]): Content["pages"][number] {
  return {
    slug: "shared-test",
    enabled: true,
    seo: null,
    nav: null,
    sections,
  };
}

test("$ref: a synced block resolves against the injected content, not the checked-in one", () => {
  const readers = createReaders(
    clone((doc) => {
      doc.blocks = { shared: sharedFaq };
      doc.pages.push(refPage([{ $ref: "shared", mode: "synced", props: null }]));
    }),
    { assertSample: false },
  );
  assert.deepEqual(readers.getPage("shared-test", "en")?.sections, [
    { type: "faq", props: { items: [{ q: "Question?", a: "Answer." }] } },
  ]);
  assert.equal(contentModule.getPage("shared-test", "en"), null);
});

test('$ref: a "copy" entry renders its own props over the block\'s', () => {
  const readers = createReaders(
    clone((doc) => {
      doc.blocks = { shared: sharedFaq };
      doc.pages.push(
        refPage([
          {
            $ref: "shared",
            mode: "copy",
            props: { items: [{ q: { el: "Δική μου", en: "Mine" }, a: { el: "Ναι", en: "Yes" } }] },
          },
        ]),
      );
    }),
    { assertSample: false },
  );
  assert.deepEqual(readers.getPage("shared-test", "el")?.sections, [
    { type: "faq", props: { items: [{ q: "Δική μου", a: "Ναι" }] } },
  ]);
});

test("$ref: a block missing from the injected content is skipped, the rest renders", () => {
  const readers = createReaders(
    clone((doc) => {
      doc.pages.push(
        refPage([
          { $ref: "gone", mode: "synced", props: null },
          { type: "prose", props: { heading: { el: "Τ", en: "T" } } },
        ]),
      );
    }),
    { assertSample: false },
  );
  assert.deepEqual(readers.getPage("shared-test", "en")?.sections, [{ type: "prose", props: { heading: "T" } }]);
});

test("$ref: the per-page getters follow a shared block too (getTestimonials)", () => {
  const sharedReviews: Content["blocks"][string] = {
    type: "reviews",
    props: { testimonials: [{ quote: { el: "Πολύ καλός", en: "Very good" }, author: "Maria Example" }] },
    hidden: false,
  };
  const readers = createReaders(
    clone((doc) => {
      doc.blocks = { shared: sharedReviews };
      // The reviews page is made here, not taken from the document: the doctor example has none.
      doc.pages = doc.pages.filter((p) => p.slug !== "reviews");
      doc.pages.push({ ...refPage([{ $ref: "shared", mode: "synced", props: null }]), slug: "reviews" });
    }),
    { assertSample: false },
  );
  assert.deepEqual(readers.getTestimonials("en"), [{ quote: "Very good", author: "M. E." }]);
});

// --- mediaOverrides -----------------------------------------------------------------

/** The first service's photo in the doctor example. */
const PHOTO = "content/media/services/cystoscopy-hero.svg";
/** The doctor example, whose cystoscopy service shows `PHOTO` (a site's own document may have no such service). */
const example = createReaders(parseContent(doctorExample), { assertSample: true });

test("mediaOverrides: a staged path wins over the /media mirror; every other path falls through", () => {
  const readers = createReaders(fresh.content, {
    assertSample: true,
    mediaOverrides: new Map([[PHOTO, "blob:preview/1"]]),
  });
  assert.equal(readers.mediaUrl(PHOTO), "blob:preview/1");
  assert.equal(readers.mediaUrl("content/media/services/other.jpg"), "/media/services/other.jpg");
  assert.equal(readers.mediaUrl(null), null);
  assert.equal(fresh.mediaUrl(PHOTO), "/media/services/cystoscopy-hero.svg");
});

test("mediaOverrides reach the service pages through the readers' own mediaUrl", () => {
  const readers = createReaders(example.content, {
    assertSample: true,
    mediaOverrides: new Map([[PHOTO, "blob:preview/1"]]),
  });
  assert.equal(readers.getServicePages("el").find((s) => s.slug === "cystoscopy")?.imageUrl, "blob:preview/1");
  assert.equal(example.getServicePages("el").find((s) => s.slug === "cystoscopy")?.imageUrl, "/media/services/cystoscopy-hero.svg");
});

// --- mediaDimensions --------------------------------------------------------------

/** Both maps are injected, never read off disk: `src/generated/media-dimensions.json`
 *  only holds real entries on a machine that has run `prebuild`, and a test that
 *  depended on that would pass here and fail on a fresh clone. */
const GENERATED = { [PHOTO]: { width: 1600, height: 1200 } };

test("mediaDimensions: the decoded size is used when nothing is authored", () => {
  const readers = createReaders(fresh.content, {
    assertSample: true,
    generatedMediaDimensions: GENERATED,
  });
  assert.deepEqual(readers.mediaDimensions(PHOTO), { width: 1600, height: 1200 });
});

test("mediaDimensions: an authored _index.json value wins over the decoder's, per field", () => {
  const readers = createReaders(fresh.content, {
    assertSample: true,
    generatedMediaDimensions: GENERATED,
    mediaIndex: { [PHOTO]: { width: 1500, height: null } },
  });
  assert.deepEqual(readers.mediaDimensions(PHOTO), { width: 1500, height: 1200 });
});

test("mediaDimensions: authored dimensions alone size a file the build never decoded", () => {
  const readers = createReaders(fresh.content, {
    assertSample: true,
    generatedMediaDimensions: {},
    mediaIndex: { [PHOTO]: { width: 900, height: 600 } },
  });
  assert.deepEqual(readers.mediaDimensions(PHOTO), { width: 900, height: 600 });
});

test("mediaDimensions: null for an unknown path and for anything that is not a non-empty string", () => {
  const readers = createReaders(fresh.content, {
    assertSample: true,
    generatedMediaDimensions: GENERATED,
  });
  assert.equal(readers.mediaDimensions("content/media/services/not-decoded.jpg"), null);
  assert.equal(readers.mediaDimensions(null), null);
  assert.equal(readers.mediaDimensions(undefined), null);
  assert.equal(readers.mediaDimensions(""), null);
  assert.equal(readers.mediaDimensions(42), null);
});

// --- assertSample -------------------------------------------------------------------

/** The document made indexable, with a reviews page of its own that carries one sample testimonial. */
function withSamples(doc: Content) {
  doc.identity.noindex = false;
  doc.pages = doc.pages.filter((p) => p.slug !== "reviews");
  doc.pages.push({
    ...refPage([{ type: "reviews", props: { testimonials: [{ quote: { el: "Ωραία", en: "Nice" }, author: "Α.", sample: true }] } }]),
    slug: "reviews",
  });
}

test("assertSample:true refuses sample items on an indexable site (the build's guard)", () => {
  const readers = createReaders(clone(withSamples), { assertSample: true });
  assert.throws(() => readers.getTestimonials("el"), /1 sample testimonial\(s\) on a site with identity\.noindex=false/);
});

test("assertSample:false never throws on a sample item (the preview renders it)", () => {
  const readers = createReaders(clone(withSamples), { assertSample: false });
  assert.doesNotThrow(() => readers.getTestimonials("el"));
  assert.equal(readers.getTestimonials("el").length, 1);
});

// --- now ------------------------------------------------------------------------------

test("now: announcement expiry uses the injected clock", () => {
  const doc = clone((d) => {
    d.announcement = {
      enabled: true,
      message: { el: "Κλειστά 25/12", en: "Closed 25/12" },
      link: null,
      showUntil: "2026-01-01",
    };
  });
  const before = createReaders(doc, { assertSample: false, now: () => Date.parse("2025-12-31T12:00:00Z") });
  assert.deepEqual(before.getAnnouncement("en"), {
    message: "Closed 25/12",
    link: null,
    showUntil: "2026-01-01",
    tone: "info",
    showFrom: null,
  });
  const after = createReaders(doc, { assertSample: false, now: () => Date.parse("2026-01-03T12:00:00Z") });
  assert.equal(after.getAnnouncement("en"), null);
});

test("SITE-006: institution, insurers and registry number read an old plain string as Greek and take an English text", () => {
  const raw = JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8"));
  const old = parseContent(raw);
  if (old.vertical !== "doctor") throw new Error("the example is a doctor's");
  // Old documents keep validating: every plain string is now the Greek half with no English.
  assert.equal(typeof raw.practice.registrationNo, "string");
  assert.deepEqual(old.practice.registrationNo, { el: raw.practice.registrationNo, en: "" });
  assert.deepEqual(old.practice.insurance[0], { el: raw.practice.insurance[0], en: "" });
  assert.deepEqual(old.practice.credentials[0].institution, { el: raw.practice.credentials[0].institution, en: "" });
  const before = createReaders(old, { assertSample: false });
  for (const locale of ["el", "en"] as const) {
    const practice = before.getPractice(locale);
    assert.equal(practice.registrationNo, raw.practice.registrationNo, `${locale}: an untranslated number shows the Greek one`);
    assert.deepEqual(practice.insurance, raw.practice.insurance);
    assert.equal(practice.credentials[0].institution, raw.practice.credentials[0].institution);
  }
  // With English, the English pages show it and the Greek ones stay as they were.
  raw.practice.registrationNo = { el: "Α.Π. 1234", en: "1948" };
  raw.practice.insurance[0] = { el: "Εθνική Ασφαλιστική", en: "National Insurance" };
  raw.practice.credentials[0].institution = { el: "ΕΚΠΑ", en: "University of Athens" };
  const after = createReaders(parseContent(raw), { assertSample: false });
  assert.equal(after.getPractice("en").registrationNo, "1948");
  assert.equal(after.getPractice("el").registrationNo, "Α.Π. 1234");
  assert.equal(after.getPractice("en").insurance[0], "National Insurance");
  assert.equal(after.getPractice("en").credentials[0].institution, "University of Athens");
  assert.equal(after.getPractice("el").credentials[0].institution, "ΕΚΠΑ");
  assert.equal(createReaders(parseContent({ ...raw, practice: { ...raw.practice, registrationNo: null } }), { assertSample: false }).getPractice("en").registrationNo, null);
});

// --- search texts written for a page that has none (plan 62) ---------------------

/** The doctor example with the search texts of its pages removed, as a new site has them. */
function exampleWithoutSeoTexts(): Content {
  const document = parseContent(JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8")));
  for (const entry of document.pages) entry.seo = null;
  return document;
}

test("getPage: a page with no search texts gets a title (home) and a description written from the name, speciality and city", () => {
  const readers = createReaders(exampleWithoutSeoTexts(), { assertSample: false });
  assert.deepEqual(readers.getPage("home", "el")?.seo, {
    title: "Ιατρείο Παπαδόπουλος – Ουρολόγος – Χειρουργός, Αθήνα",
    description: "Ιατρείο Παπαδόπουλος – Ουρολόγος – Χειρουργός, Αθήνα. Επικοινωνήστε μαζί μας για ραντεβού.",
    ogImage: null,
  });
  // The English page uses the English name, speciality and city, and the page's menu name.
  assert.equal(readers.getPage("home", "en")?.seo.title, "Papadopoulos Medical Office – Urologist – Surgeon, Athens");
  assert.equal(readers.getPage("contact", "en")?.seo.description, "Contact – Papadopoulos Medical Office – Urologist – Surgeon, Athens. Get in touch to book an appointment.");
  // Only the home page's title is written: every other page already has its menu name as the title.
  assert.equal(readers.getPage("contact", "el")?.seo.title, undefined);
});

test("getPage: a page's own search texts are returned exactly as they are, whole or in part", () => {
  const document = exampleWithoutSeoTexts();
  const home = document.pages.find((entry) => entry.slug === "home");
  if (!home) throw new Error("fixture: no home page");
  home.seo = { title: { el: "Δικός μου τίτλος", en: "" }, description: { el: "  ", en: "" }, ogImage: null };
  const seo = createReaders(document, { assertSample: false }).getPage("home", "en")?.seo;
  assert.equal(seo?.title, "Δικός μου τίτλος", "the Greek text shows on the English page while there is no English one");
  assert.match(seo?.description ?? "", /^Papadopoulos Medical Office – /, "a blank description is written");
});

test("getThemeStyleSheet: only a theme with reading 'comfortable' gets the reading sheet (RS-UI-S27)", () => {
  assert.ok(!example.getThemeStyleSheet().includes("--reading-body:"), "the committed doctor example has no reading sheet");
  const document = parseContent(doctorExample);
  document.theme.reading = "comfortable";
  const sheet = createReaders(document, { assertSample: true }).getThemeStyleSheet();
  assert.ok(sheet.includes("--reading-body:"));
  assert.equal(sheet.replace(readingStyleSheet({ reading: "comfortable" }), ""), example.getThemeStyleSheet(), "the rest of the sheet keeps its place");
});

test("getThemeStyleSheet: only a document with a strong colour-look first screen has --site-strong (RS-UI-S24)", () => {
  assert.ok(!example.getThemeStyleSheet().includes("--site-strong:"), "the committed doctor example has no strong colour");
  const document = parseContent(doctorExample);
  const home = document.pages.find((entry) => entry.slug === "home");
  const hero = home?.sections.find((section) => "type" in section && section.type === "doctor-hero");
  assert.ok(hero && "type" in hero, "the example has a doctor-hero on its home page");
  hero.props = { ...hero.props, layout: "color-photo" };
  const strong = createReaders(document, { assertSample: true }).getThemeStyleSheet();
  assert.match(strong, /:root:root\{--site-strong:#[0-9a-f]{6}\}/);
  assert.equal(strong.replace(/:root:root\{--site-strong:#[0-9a-f]{6}\}/, ""), example.getThemeStyleSheet(), "nothing else changes");
  hero.props = { ...hero.props, colorFill: "tint" };
  const tint = createReaders(document, { assertSample: true }).getThemeStyleSheet();
  assert.ok(!tint.includes("--site-strong:") && tint.includes("--tone-tint:"), "the soft tint writes the tint variable, not the strong colour");
});

test("getThemeStyleSheet: reading set and then removed gives the sheet that never had it (RS-UI-S27)", () => {
  const document = parseContent(doctorExample);
  document.theme.reading = "comfortable";
  delete document.theme.reading;
  assert.equal(createReaders(document, { assertSample: true }).getThemeStyleSheet(), example.getThemeStyleSheet());
});

test("getPage: a site with no name has nothing to write from, and a page keeps what it had", () => {
  const document = exampleWithoutSeoTexts();
  // An empty business name is the doctor's name (RS-UX-FIX-02), so the site has none only when that is empty too.
  document.identity.name = { el: "", en: "" };
  document.practice.doctorName = { el: "", en: "" };
  const seo = createReaders(document, { assertSample: false }).getPage("home", "el")?.seo;
  assert.equal(seo?.title, undefined);
  assert.equal(seo?.description, undefined);
});
