import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import contentJson from "../../content/content.json";
import * as contentModule from "@/lib/content";
import { createReaders } from "@/lib/readers";
import { parseContent, type DoctorContent } from "@/lib/schema";
import type { Locale } from "@/lib/types";

const LOCALES: Locale[] = ["el", "en"];
const HERO = "content/media/services/cystoscopy-hero.svg";
/** "content/media/x.svg" -> "/media/x.svg", the URL the mirror serves. */
const mediaPath = (path: string) => `/media/${path.slice("content/media/".length)}`;

/** The shipped doctor example, parsed fresh and optionally mutated (never the shared parse). */
function exampleDoc(mutate: (doc: DoctorContent) => void = () => {}): DoctorContent {
  const doc = parseContent(JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8")));
  assert.equal(doc.vertical, "doctor");
  if (doc.vertical !== "doctor") throw new Error("unreachable");
  mutate(doc);
  return doc;
}

/** `generatedMediaDimensions: {}` so no test depends on whether `prebuild` has run on this machine. */
const readersFor = (doc: DoctorContent, extra: Partial<Parameters<typeof createReaders>[1]> = {}) =>
  createReaders(doc, { assertSample: false, generatedMediaDimensions: {}, ...extra });

/** The props of every inline `services` section, with the slug of the page that holds it (a `$ref` entry has no type of its own). */
const servicesSections = (doc: DoctorContent) =>
  doc.pages.flatMap((page) =>
    page.sections.flatMap((s) => ("type" in s && s.type === "services" ? [{ pageSlug: page.slug, props: s.props }] : [])),
  );

/** The `defaultIcon` the example's `services` sections share (the todo's step 9 writes one; p17-40 may have chosen another path). */
const exampleDefaultIcon = (): string => {
  const icon = servicesSections(exampleDoc())
    .map((s) => s.props.defaultIcon)
    .find((v): v is string => typeof v === "string" && v.length > 0);
  if (!icon) throw new Error("fixture: no services section of the doctor example has a defaultIcon");
  return icon;
};

const servicesPage = (doc: DoctorContent) => {
  const page = doc.pages.find((p) => p.slug === "services");
  if (!page) throw new Error('fixture: the doctor example has no "services" page');
  return page;
};

/** The header group fed by the services (`source: "services"`); no page is touched. */
function withServicesGroup(doc: DoctorContent) {
  const others = doc.site.header.groups.filter((g) => g.key !== "services");
  doc.site.header.groups = [...others, { key: "services", label: { el: "Υπηρεσίες", en: "Services" }, order: 2, source: "services" }];
}

/** ... and the hub page as its first static child (its own menu entry reads "All services"). */
function withHubInServicesGroup(doc: DoctorContent) {
  withServicesGroup(doc);
  servicesPage(doc).nav = { label: { el: "Όλες οι υπηρεσίες", en: "All services" }, order: 0, area: "header", group: "services" };
}

/** The doctor site has no `/services` page: delete it (the engine example keeps one, to show both). */
function withoutHub(doc: DoctorContent) {
  doc.pages = doc.pages.filter((p) => p.slug !== "services");
}

/** No menu labels at all: no page has a nav entry and no header group exists. */
function withoutMenu(doc: DoctorContent) {
  for (const page of doc.pages) page.nav = null;
  doc.site.header.groups = [];
}

// --- the doctor example --------------------------------------------------------------------

test("the doctor example: one page per practice.services entry, in list order, with its path", () => {
  const doc = exampleDoc();
  const readers = readersFor(doc);
  for (const locale of LOCALES) {
    const pages = readers.getServicePages(locale);
    assert.deepEqual(pages.map((p) => p.slug), doc.practice.services.map((s) => s.slug));
    assert.ok(pages.length >= 2, "the example lists at least two services (readers.test.ts pins two)");
    for (const page of pages) assert.equal(page.path, `/services/${page.slug}`);
  }
  const [first] = doc.practice.services;
  const en = readers.getServicePages("en")[0];
  assert.equal(en.name, first.name.en);
  assert.equal(en.description, first.description.en);
  assert.equal(en.duration, first.duration);
  assert.equal(readers.getServicePages("el")[0].name, first.name.el);
});

test("the fixture: cystoscopy has a hero image, alt text and two paragraphs; consultation has none and shows the placeholder", () => {
  const readers = readersFor(exampleDoc());
  const pages = readers.getServicePages("el");
  const cystoscopy = pages.find((p) => p.slug === "cystoscopy");
  const consultation = pages.find((p) => p.slug === "consultation");
  assert.ok(cystoscopy && consultation);

  assert.equal(cystoscopy.image, HERO);
  assert.equal(cystoscopy.imageUrl, mediaPath(HERO));
  assert.ok(cystoscopy.imageAlt.length > 0, "a real photo carries alt text");
  assert.equal(cystoscopy.paragraphs.length, 2);
  assert.equal(readers.getServicePages("en")[0].paragraphs.length, 2);
  assert.equal(cystoscopy.imageWidth, null, "an svg is never decoded: the page renders a plain <img>");

  assert.equal(consultation.image, null);
  assert.equal(consultation.imageUrl, null);
  assert.equal(consultation.imageAlt, "");
  assert.deepEqual(consultation.paragraphs, []);
  assert.equal(consultation.placeholderUrl, mediaPath(exampleDefaultIcon()), "the services section's defaultIcon");
});

test("placeholderUrl: the service's own icon wins over the shared defaultIcon; no pictogram at all -> null", () => {
  const doc = exampleDoc();
  const own = doc.practice.services.find((s) => s.slug === "cystoscopy")?.icon;
  assert.ok(own, "the example's cystoscopy carries its own pictogram");
  const cystoscopy = readersFor(doc).getServicePages("el").find((p) => p.slug === "cystoscopy");
  assert.equal(cystoscopy?.placeholderUrl, mediaPath(own));

  const none = readersFor(
    exampleDoc((doc) => {
      for (const { props } of servicesSections(doc)) delete props.defaultIcon;
    }),
  );
  assert.equal(none.getServicePages("el").find((p) => p.slug === "consultation")?.placeholderUrl, null);
});

test("defaultIcon is found on the services page, then home, then any other page", () => {
  const onlyOn = (slug: string, icon: string) =>
    exampleDoc((doc) => {
      for (const { pageSlug, props } of servicesSections(doc)) {
        if (pageSlug === slug) props.defaultIcon = icon;
        else delete props.defaultIcon;
      }
    });
  const consultation = (doc: DoctorContent) => readersFor(doc).getServicePages("el").find((p) => p.slug === "consultation")?.placeholderUrl;
  assert.equal(consultation(onlyOn("services", "content/media/a.svg")), "/media/a.svg");
  assert.equal(consultation(onlyOn("home", "content/media/b.svg")), "/media/b.svg");
  const both = exampleDoc((doc) => {
    for (const { pageSlug, props } of servicesSections(doc)) props.defaultIcon = `content/media/${pageSlug}.svg`;
  });
  assert.equal(consultation(both), "/media/services.svg", "the services page's section is consulted first");
});

test("a staged upload (mediaOverrides) wins over the /media mirror, for the photo and for the placeholder", () => {
  const readers = readersFor(exampleDoc(), {
    mediaOverrides: new Map([
      [HERO, "blob:preview/hero"],
      [exampleDefaultIcon(), "blob:preview/cross"],
    ]),
  });
  const pages = readers.getServicePages("el");
  assert.equal(pages.find((p) => p.slug === "cystoscopy")?.imageUrl, "blob:preview/hero");
  assert.equal(pages.find((p) => p.slug === "consultation")?.placeholderUrl, "blob:preview/cross");
});

test("a decoded or authored image size reaches the page (it reserves the layout and picks the variants)", () => {
  const readers = readersFor(exampleDoc(), { generatedMediaDimensions: { [HERO]: { width: 1200, height: 800 } } });
  const page = readers.getServicePages("el").find((p) => p.slug === "cystoscopy");
  assert.equal(page?.imageWidth, 1200);
  assert.equal(page?.imageHeight, 800);
});

test("locale resolution: a missing English text falls back to the Greek one, field by field", () => {
  const readers = readersFor(
    exampleDoc((doc) => {
      const [first] = doc.practice.services;
      first.body = { el: "Ελληνική πρώτη.\n\nΕλληνική δεύτερη.", en: "" };
      first.imageAlt = { el: "Ελληνικό alt", en: "" };
      first.seo = { title: { el: "Ελληνικός τίτλος", en: "" }, description: null };
    }),
  );
  const en = readers.getServicePages("en")[0];
  assert.deepEqual(en.paragraphs, ["Ελληνική πρώτη.", "Ελληνική δεύτερη."]);
  assert.equal(en.imageAlt, "Ελληνικό alt");
  assert.equal(en.seo.title, "Ελληνικός τίτλος");
  assert.equal(en.name, "Cystoscopy", "a translated field is not overwritten by the fallback");
});

test("seo overrides are undefined when unset or blank, so the route falls back to the name and the generated description", () => {
  const readers = readersFor(
    exampleDoc((doc) => {
      doc.practice.services[0].seo = { title: { el: "  ", en: "" }, description: { el: "Δική μου περιγραφή", en: "My description" } };
      // The example gives the consultation service its own seo now; this test needs one without.
      doc.practice.services[1].seo = null;
    }),
  );
  const [first, second] = readers.getServicePages("en");
  assert.equal(first.seo.title, undefined);
  assert.equal(first.seo.description, "My description");
  assert.deepEqual(second.seo, { title: undefined, description: undefined });
});

// --- the gate: a doctor document with at least one service, and nothing else ------------------------------

test("service pages exist for any doctor document with services - the services hub page is optional", () => {
  const withHub = readersFor(exampleDoc());
  const expected = withHub.getServicePages("el").map((p) => p.slug);
  assert.ok(expected.length >= 2);
  const routeSlugs = expected.map((slug) => `services/${slug}`);
  assert.deepEqual(withHub.getServiceRoutes().map((r) => r.slug), routeSlugs);

  const variants: [string, (doc: DoctorContent) => void][] = [
    ["hub disabled", (doc) => { servicesPage(doc).enabled = false; }],
    ["hub absent (the doctor site has none)", withoutHub],
    ["hub with no sections (not routable)", (doc) => { servicesPage(doc).sections = []; }],
  ];
  for (const [label, mutate] of variants) {
    const readers = readersFor(exampleDoc(mutate));
    for (const locale of LOCALES) assert.deepEqual(readers.getServicePages(locale).map((p) => p.slug), expected, label);
    assert.deepEqual(readers.getServiceRoutes().map((r) => r.slug), routeSlugs, label);
  }

  const noServices = readersFor(exampleDoc((doc) => { doc.practice.services = []; }));
  assert.deepEqual(noServices.getServicePages("el"), []);
  assert.deepEqual(noServices.getServiceRoutes(), [], "no services, no service pages - hub or not");
  const noServicesNoHub = readersFor(exampleDoc((doc) => { doc.practice.services = []; withoutHub(doc); }));
  assert.deepEqual(noServicesNoHub.getServicePages("el"), []);
});

test("without the hub page the placeholder still comes from the home page's services section", () => {
  const readers = readersFor(exampleDoc(withoutHub));
  const consultation = readers.getServicePages("el").find((p) => p.slug === "consultation");
  assert.equal(consultation?.placeholderUrl, mediaPath(exampleDefaultIcon()));
});

test("getServiceRoutes: locale-free RoutablePages the sitemap, the checklist, the audits and the redirect guard can iterate", () => {
  const readers = readersFor(exampleDoc());
  const routes = readers.getServiceRoutes();
  assert.deepEqual(routes.map((r) => r.slug), readers.getServicePages("el").map((p) => `services/${p.slug}`));
  for (const route of routes) {
    assert.equal(route.path, `/${route.slug}`);
    assert.equal(route.sectionBuilt, false, "rendered by the services/[service] route, not by section composition");
  }
});

test("getServicesContext: no menu labels at all -> null labels (the route falls back to its messages); the hub's href is set while the hub page exists", () => {
  const readers = readersFor(exampleDoc(withoutMenu));
  for (const locale of LOCALES) {
    assert.deepEqual(readers.getServicesContext(locale), { homeLabel: null, indexLabel: null, indexHref: "/services" });
  }
});

test("getServicesContext: with no services group the hub is named by its own menu label, and home by its label", () => {
  const readers = readersFor(
    exampleDoc((doc) => {
      withoutMenu(doc);
      doc.pages.find((p) => p.slug === "home")!.nav = { label: { el: "Αρχική", en: "Home" }, order: 0, area: "header", group: null };
      servicesPage(doc).nav = { label: { el: "Όλες οι υπηρεσίες", en: "" }, order: 1, area: "header", group: null };
    }),
  );
  assert.deepEqual(readers.getServicesContext("en"), { homeLabel: "Home", indexLabel: "Όλες οι υπηρεσίες", indexHref: "/services" }, "en falls back to el, field by field");
  assert.equal(readers.getServicesContext("el").homeLabel, "Αρχική");
});

test("getServicesContext: the services group's label names the hub, ahead of the hub's own menu entry", () => {
  const readers = readersFor(exampleDoc(withHubInServicesGroup)); // the hub's own entry reads "All services"
  assert.equal(readers.getServicesContext("el").indexLabel, "Υπηρεσίες");
  assert.equal(readers.getServicesContext("en").indexLabel, "Services");

  const elOnly = readersFor(
    exampleDoc((doc) => {
      withHubInServicesGroup(doc);
      doc.site.header.groups.find((g) => g.source === "services")!.label = { el: "Υπηρεσίες", en: "" };
    }),
  );
  assert.equal(elOnly.getServicesContext("en").indexLabel, "Υπηρεσίες", "an untranslated group label falls back to el");
});

test("getServicesContext: only the group fed by the services source counts, and an empty label falls through to the hub's", () => {
  const otherGroup = readersFor(
    exampleDoc((doc) => {
      withoutMenu(doc);
      doc.site.header.groups = [{ key: "about", label: { el: "Σχετικά με τον Ιατρό", en: "About the doctor" }, order: 1, source: null }];
    }),
  );
  assert.equal(otherGroup.getServicesContext("el").indexLabel, null, "a group without a source is not the services group");

  const blankGroup = readersFor(
    exampleDoc((doc) => {
      withHubInServicesGroup(doc);
      doc.site.header.groups.find((g) => g.source === "services")!.label = { el: "", en: "" };
    }),
  );
  assert.equal(blankGroup.getServicesContext("el").indexLabel, "Όλες οι υπηρεσίες", "an empty group label falls through to the hub's own label");
});

test("getServicesContext: a label with no text (whitespace only) counts as unset, as a menu label with no text does in nav.ts", () => {
  const readers = readersFor(
    exampleDoc((doc) => {
      withHubInServicesGroup(doc);
      doc.site.header.groups.find((g) => g.source === "services")!.label = { el: "   ", en: "" };
      doc.pages.find((p) => p.slug === "home")!.nav = { label: { el: "  ", en: "" }, order: 0, area: "header", group: null };
    }),
  );
  assert.equal(readers.getServicesContext("el").indexLabel, "Όλες οι υπηρεσίες", "a blank group label falls through to the hub's own label");
  assert.equal(readers.getServicesContext("el").homeLabel, null, "a blank home label is unset");
});

test("getServicesContext: the hub's href is null while the hub is off, whatever its labels", () => {
  const off = readersFor(exampleDoc((doc) => { withHubInServicesGroup(doc); servicesPage(doc).enabled = false; }));
  assert.equal(off.getServicesContext("el").indexHref, null, "no link to a hub that is not built");
});

test("getServicesContext without a hub page (the doctor site): no href, the services group still names it, the pages still exist", () => {
  const grouped = readersFor(exampleDoc((doc) => { withoutMenu(doc); withoutHub(doc); withServicesGroup(doc); }));
  assert.deepEqual(grouped.getServicesContext("el"), { homeLabel: null, indexLabel: "Υπηρεσίες", indexHref: null });
  assert.deepEqual(grouped.getServicesContext("en"), { homeLabel: null, indexLabel: "Services", indexHref: null });
  assert.ok(grouped.getServicePages("el").length >= 2, "the pages do not need the hub");

  const bare = readersFor(exampleDoc((doc) => { withoutMenu(doc); withoutHub(doc); }));
  assert.deepEqual(bare.getServicesContext("el"), { homeLabel: null, indexLabel: null, indexHref: null }, "the route then falls back to its messages");
});

// --- the navigation group fed by the services -------------------------------------------------------

function servicesGroup(readers: ReturnType<typeof readersFor>, locale: Locale) {
  const group = readers.getNav(locale).header.find((item) => item.type === "group" && item.key === "services");
  return group && group.type === "group" ? group : null;
}

test("getNav: the services group lists the hub first, then every service page in list order", () => {
  const readers = readersFor(exampleDoc(withHubInServicesGroup));
  const group = servicesGroup(readers, "en");
  assert.ok(group, "the services group is in the header");
  assert.equal(group.label, "Services");
  assert.deepEqual(
    group.children.map((c) => [c.label, c.href, c.slug]),
    [
      ["All services", "/services", "services"],
      ["Cystoscopy", "/services/cystoscopy", "services/cystoscopy"],
      ["Consultation", "/services/consultation", "services/consultation"],
    ],
  );
});

test("getNav without a hub page (absent or disabled): the services group lists only the service pages, in list order", () => {
  const variants: ((doc: DoctorContent) => void)[] = [
    (doc) => { withoutHub(doc); withServicesGroup(doc); },
    (doc) => { withHubInServicesGroup(doc); servicesPage(doc).enabled = false; },
  ];
  for (const mutate of variants) {
    const group = servicesGroup(readersFor(exampleDoc(mutate)), "en");
    assert.ok(group, "a group with only generated children is kept");
    assert.deepEqual(
      group.children.map((c) => [c.label, c.href, c.slug]),
      [
        ["Cystoscopy", "/services/cystoscopy", "services/cystoscopy"],
        ["Consultation", "/services/consultation", "services/consultation"],
      ],
    );
  }
});

test("getNav: with no service pages the group keeps only the hub, and with neither it disappears", () => {
  const noServices = readersFor(exampleDoc((doc) => { withHubInServicesGroup(doc); doc.practice.services = []; }));
  assert.deepEqual(servicesGroup(noServices, "el")?.children.map((c) => c.href), ["/services"]);

  const neither = readersFor(exampleDoc((doc) => { withServicesGroup(doc); withoutHub(doc); doc.practice.services = []; }));
  assert.equal(servicesGroup(neither, "el"), null, "no static child and no service pages -> no group");
});

// --- the bindings ---------------------------------------------------------------------------------------

test("the built readers and a fresh factory over the same content.json agree on the service pages", () => {
  const built = contentModule.builtReaders;
  const fresh = createReaders(parseContent(contentJson), { assertSample: true });
  assert.deepEqual(built.getServiceRoutes(), fresh.getServiceRoutes());
  for (const locale of LOCALES) {
    assert.deepEqual(built.getServicePages(locale).map((s) => s.slug), fresh.getServicePages(locale).map((s) => s.slug));
    assert.deepEqual(built.getServicesContext(locale), fresh.getServicesContext(locale));
  }
});
