import assert from "node:assert/strict";
import { test } from "node:test";
import contentJson from "../../content/content.json";
import doctorJson from "../../content/examples/doctor.content.json";
import {
  dynamicRouteSlugs,
  FIXED_ROUTE_SLUGS,
  hasFixedRoute,
  isSectionBuiltPage,
  LEGAL_SLUGS,
  PLACEHOLDER_SLUG,
  homeOpensWithHero,
  pageFrameClass,
  prunableSlugs,
  resolvedPages,
  routablePages,
} from "@/lib/page-rules";
import { isEmptyMediaPage } from "@/lib/media-items";
import { addPage } from "@/lib/page-ops";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import { SECTION_TYPE_SET } from "@/lib/section-types";
import { pageAlternates, ROUTE_PATH, routePath } from "@/lib/seo";

/** A stand-in registry: the rules take the type set as an argument, so a test
 *  can name exactly the types it cares about. */
const TYPES: ReadonlySet<string> = new Set(["doctor-hero", "about-doctor", "prose", "services"]);
const sections = (...types: string[]) => types.map((type) => ({ type }));
const page = (slug: string, types: string[], enabled = true) => ({ slug, enabled, sections: sections(...types) });

/** Slugs no fixed route has: an owner's own pages, built from their sections like every other. */
const OWN_PAGE_SLUGS = ["team", "prices", "insurance", "reviews", "faq"];

// --- isSectionBuiltPage ---------------------------------------------------------

test("home built from registry sections is section-built", () => {
  assert.equal(isSectionBuiltPage("home", sections("doctor-hero", "about-doctor"), TYPES), true);
});

test("every page is built from its sections, whatever its slug: a fixed route and the owner's own alike", () => {
  for (const slug of ["about", "contact", "gallery", "services", "my-own-page", ...OWN_PAGE_SLUGS]) {
    assert.equal(isSectionBuiltPage(slug, sections("doctor-hero", "prose"), TYPES), true, slug);
  }
});

test("an empty page is not section-built ([].every() is true, and a page with no section has no <h1>)", () => {
  assert.equal(isSectionBuiltPage("about", [], TYPES), false);
  assert.equal(isSectionBuiltPage("home", [], TYPES), false);
  assert.equal(isSectionBuiltPage("services", [], TYPES), false);
});

test("one section type outside the registry and the whole page is not section-built", () => {
  assert.equal(isSectionBuiltPage("about", sections("about-doctor", "about-header"), TYPES), false);
  assert.equal(isSectionBuiltPage("services", sections("services", "no-such-type"), TYPES), false);
});

test("a slug with no fixed route is section-built when every section is in the registry", () => {
  assert.equal(isSectionBuiltPage("services", sections("services", "prose"), TYPES), true);
  assert.equal(isSectionBuiltPage("my-own-page", sections("prose"), TYPES), true);
});

test("about, contact and the legal pages are built from their sections", () => {
  assert.equal(isSectionBuiltPage("about", sections("about-doctor"), TYPES), true);
  assert.equal(isSectionBuiltPage("contact", sections("prose"), TYPES), true);
  // A fake registry that knows `legal`, as the real one does.
  const withLegal = new Set([...TYPES, "legal"]);
  assert.equal(isSectionBuiltPage("privacy", sections("legal"), withLegal), true);
  assert.equal(isSectionBuiltPage("terms", sections("legal"), withLegal), true);
  assert.equal(isSectionBuiltPage("cookies", sections("legal"), withLegal), true);
  assert.equal(isSectionBuiltPage("privacy", sections("legal"), TYPES), false, "`legal` is not in this registry");
});

test("the real registry's type set drives the rule end to end — a type it lacks is not section-built", () => {
  assert.equal(isSectionBuiltPage("services", sections("services", "credentials", "cv"), SECTION_TYPE_SET), true);
  assert.equal(isSectionBuiltPage("home", sections("doctor-hero", "services"), SECTION_TYPE_SET), true);
  for (const type of ["hero", "story", "why", "location", "about-header", "no-such-type"]) {
    assert.equal(isSectionBuiltPage("home", sections("doctor-hero", type), SECTION_TYPE_SET), false, type);
  }
});

// --- the constants ---------------------------------------------------------------

test("the fixed routes are home, about, gallery, contact and the legal pages; the legal set is exactly the spec's", () => {
  assert.deepEqual([...FIXED_ROUTE_SLUGS].sort(), ["about", "contact", "cookies", "gallery", "home", "privacy", "terms"]);
  assert.deepEqual([...LEGAL_SLUGS].sort(), ["cookies", "privacy", "terms"]);
  for (const slug of LEGAL_SLUGS) assert.equal(hasFixedRoute(slug), true, slug);
});

test("FIXED_ROUTE_SLUGS is ROUTE_PATH's own key list, home included", () => {
  assert.deepEqual([...FIXED_ROUTE_SLUGS], Object.keys(ROUTE_PATH));
  assert.ok(FIXED_ROUTE_SLUGS.includes("home"));
  assert.equal(FIXED_ROUTE_SLUGS.length, 7);
});

test("hasFixedRoute: the fixed slugs yes, anything else no — inherited object keys are not routes", () => {
  for (const slug of FIXED_ROUTE_SLUGS) assert.equal(hasFixedRoute(slug), true, slug);
  for (const slug of ["services", "blog", "", "About", "__no-section-pages__", ...OWN_PAGE_SLUGS]) assert.equal(hasFixedRoute(slug), false, slug);
  // `slug` is a free string in content.json: `"toString" in ROUTE_PATH` is true through the prototype chain.
  for (const slug of ["constructor", "toString", "hasOwnProperty", "__proto__", "valueOf"]) {
    assert.equal(hasFixedRoute(slug), false, slug);
  }
});

test("the placeholder slug is not a fixed route, so it can never be mistaken for one", () => {
  assert.equal(PLACEHOLDER_SLUG, "__no-section-pages__");
  assert.equal(hasFixedRoute(PLACEHOLDER_SLUG), false);
});

// --- pageFrameClass --------------------------------------------------------------

test("pageFrameClass: a home opening with the hero has no frame class (its <main> stays bare)", () => {
  assert.equal(pageFrameClass("home", [{ type: "doctor-hero" }, { type: "services" }]), "");
});

test("pageFrameClass: a home opening with anything else clears the navbar like every other page (plan 45, C4)", () => {
  const frame = "pt-20 pb-4 md:pt-24";
  assert.equal(pageFrameClass("home", [{ type: "parts" }, { type: "doctor-hero" }]), frame);
  assert.equal(pageFrameClass("home", []), frame, "an empty home has nothing under the header either");
  assert.equal(homeOpensWithHero([{ type: "doctor-hero" }]), true);
  assert.equal(homeOpensWithHero([{ type: "prose" }]), false);
});

test("pageFrameClass: the legal pages keep the exact frame the old LegalPage <main> had", () => {
  const legal = "mx-auto max-w-3xl px-4 pt-24 pb-12 md:px-6 md:pt-28";
  assert.equal(pageFrameClass("privacy"), legal);
  assert.equal(pageFrameClass("terms"), legal);
  assert.equal(pageFrameClass("cookies"), legal);
});

test("pageFrameClass: every other section-built page clears the fixed navbar", () => {
  const frame = "pt-20 pb-4 md:pt-24";
  for (const slug of ["about", "contact", "services", "my-own-page", "gallery"]) {
    assert.equal(pageFrameClass(slug), frame, slug);
  }
});

// --- routePath / pageAlternates --------------------------------------------------

test("routePath: a fixed route keeps its ROUTE_PATH entry, any other slug is /<slug>", () => {
  assert.equal(routePath("home"), "");
  assert.equal(routePath("about"), "/about");
  assert.equal(routePath("privacy"), "/privacy");
  assert.equal(routePath("services"), "/services");
  assert.equal(routePath("my-own-page"), "/my-own-page");
  assert.equal(routePath("faq"), "/faq", "an owner's own page is served at its slug");
  for (const [slug, path] of Object.entries(ROUTE_PATH)) assert.equal(routePath(slug), path, slug);
});

test("routePath: a slug that happens to be an Object.prototype key is an ordinary page, not a function", () => {
  assert.equal(routePath("constructor"), "/constructor");
  assert.equal(routePath("toString"), "/toString");
});

test("pageAlternates takes any page slug: a fixed route as before, another slug at /<slug>", () => {
  assert.deepEqual(pageAlternates("el", "services"), {
    canonical: "/el/services",
    languages: { el: "/el/services", en: "/en/services", "x-default": "/el/services" },
  });
  assert.deepEqual(pageAlternates("en", "contact"), {
    canonical: "/en/contact",
    languages: { el: "/el/contact", en: "/en/contact", "x-default": "/el/contact" },
  });
  assert.deepEqual(pageAlternates("en", "home"), {
    canonical: "/en",
    languages: { el: "/el", en: "/en", "x-default": "/el" },
  });
});

// --- routablePages ---------------------------------------------------------------

test("routablePages leaves out a disabled page, however it is built", () => {
  const routable = routablePages([page("home", ["doctor-hero"]), page("services", ["services"], false), page("about", ["about-doctor"], false)], TYPES);
  assert.deepEqual(routable.map((p) => p.slug), ["home"]);
});

test("routablePages: privacy, terms and cookies are routable only when section-built", () => {
  const withLegal = new Set([...TYPES, "legal"]);
  const pages = [page("privacy", []), page("terms", ["legal"]), page("cookies", ["not-legal"])];
  // Nothing to fall back to: a legal page with no (or an unknown) section is not served.
  assert.deepEqual(routablePages(pages, withLegal).map((p) => p.slug), ["terms"]);
  assert.deepEqual(routablePages(pages, TYPES), [], "with a registry that lacks `legal`, none is served");
});

test("routablePages: a fixed route is routable only when built from its sections — there is no layout to fall back to", () => {
  assert.deepEqual(routablePages([page("about", ["about-header"])], TYPES), []);
  assert.deepEqual(routablePages([page("contact", [])], TYPES), []);
  assert.deepEqual(routablePages([page("about", ["about-doctor"])], TYPES), [{ slug: "about", path: "/about", sectionBuilt: true }]);
});

test("routablePages: a slug with no fixed route is routable when section-built, and at /<slug>", () => {
  assert.deepEqual(routablePages([page("services", ["services"]), page("my-own-page", ["prose", "about-doctor"])], TYPES), [
    { slug: "services", path: "/services", sectionBuilt: true },
    { slug: "my-own-page", path: "/my-own-page", sectionBuilt: true },
  ]);
});

test("routablePages: a slug with no fixed route and no full set of registry sections has nothing to render, so it is not routable", () => {
  assert.deepEqual(routablePages([page("services", []), page("extra", ["services", "no-such-type"])], TYPES), []);
});

test("routablePages: paths come from routePath (home is the locale root), order is the document's, and each entry has exactly slug/path/sectionBuilt", () => {
  const routable = routablePages([page("services", ["services"]), page("home", ["doctor-hero"]), page("contact", ["prose"]), page("about", ["about-doctor"])], TYPES);
  assert.deepEqual(routable, [
    { slug: "services", path: "/services", sectionBuilt: true },
    { slug: "home", path: "", sectionBuilt: true },
    { slug: "contact", path: "/contact", sectionBuilt: true },
    { slug: "about", path: "/about", sectionBuilt: true },
  ]);
  for (const entry of routable) assert.equal(entry.path, routePath(entry.slug));
});

test("routablePages: a home with an empty or unknown-typed body is not routable (the menu and the sitemap leave it out)", () => {
  assert.deepEqual(routablePages([page("home", [])], TYPES), []);
  assert.deepEqual(routablePages([page("home", ["no-such-type"])], TYPES), []);
});

// --- the real documents -----------------------------------------------------------

/** A document's pages as the routes hand them over: RESOLVED sections, as `getPage` returns them. */
function pagesOf(document: unknown) {
  const readers = createReaders(parseContent(document), { assertSample: false });
  return readers.content.pages.map((p) => ({
    slug: p.slug,
    enabled: p.enabled,
    sections: readers.getPage(p.slug, "el")?.sections ?? [],
  }));
}

test("the doctor example serves home, about, services, gallery, contact, privacy, terms and cookies, every one built from its sections", () => {
  const routable = routablePages(pagesOf(doctorJson), SECTION_TYPE_SET);
  assert.deepEqual(routable.find((p) => p.slug === "home"), { slug: "home", path: "", sectionBuilt: true });
  assert.deepEqual(
    routable.map((p) => p.slug),
    ["home", "about", "services", "gallery", "contact", "privacy", "terms", "cookies"],
  );
  assert.ok(routable.every((p) => p.sectionBuilt), "every page of the example is built from its sections");
  assert.deepEqual(
    routable.map((p) => p.path),
    ["", "/about", "/services", "/gallery", "/contact", "/privacy", "/terms", "/cookies"],
  );
});

// --- dynamicRouteSlugs -----------------------------------------------------------

test("dynamicRouteSlugs: enabled, section-built pages with no fixed route — what the [slug] route serves", () => {
  const slugs = dynamicRouteSlugs(
    [
      page("home", ["doctor-hero"]),
      page("about", ["about-doctor"]), // section-built, but a fixed route has its own page.tsx
      page("services", ["services", "prose"]),
      page("my-own-page", ["prose"]),
      page("faq", ["prose"]), // an owner's own page
      page("draft-page", ["prose"], false), // disabled
      page("empty-page", []), // nothing to render
      page("odd-page", ["prose", "no-such-type"]), // a type the registry lacks
    ],
    TYPES,
  );
  assert.deepEqual(slugs, ["services", "my-own-page", "faq"]);
});

test("dynamicRouteSlugs is empty for a document whose every page has a fixed route, which is what the placeholder slug is for", () => {
  assert.deepEqual(dynamicRouteSlugs([page("home", ["doctor-hero"]), page("about", ["about-doctor"])], TYPES), []);
});

test("dynamicRouteSlugs names a doctor's services page", () => {
  // The doctor example's only page with no fixed route is its services page (about, contact, privacy and terms have one each).
  assert.deepEqual(dynamicRouteSlugs(pagesOf(doctorJson), SECTION_TYPE_SET), ["services"]);
  // A document that has no such page yet gets one when it adds it.
  const doctor = structuredClone(doctorJson);
  doctor.pages = doctor.pages.filter((p) => p.slug !== "services");
  assert.deepEqual(dynamicRouteSlugs(pagesOf(doctor), SECTION_TYPE_SET), []);
  doctor.pages.push({ slug: "services", sections: [{ type: "services", props: {} }] } as never);
  assert.deepEqual(dynamicRouteSlugs(pagesOf(doctor), SECTION_TYPE_SET), ["services"]);
});

// --- resolvedPages ---------------------------------------------------------------

test("resolvedPages hands the rules the same pages the routes get from getPage, for both real documents", () => {
  for (const document of [contentJson, doctorJson]) {
    const readers = createReaders(parseContent(document), { assertSample: false });
    const viaGetPage = readers.content.pages.map((p) => ({
      slug: p.slug,
      enabled: p.enabled,
      types: (readers.getPage(p.slug, "el")?.sections ?? []).map((s) => s.type),
    }));
    const viaResolvedPages = resolvedPages(readers.content).map((p) => ({
      slug: p.slug,
      enabled: p.enabled,
      types: p.sections.map((s) => s.type),
    }));
    assert.deepEqual(viaResolvedPages, viaGetPage);
  }
});

test("resolvedPages follows a $ref against blocks (synced and copy) and drops an entry whose block is missing", () => {
  const document = parseContent({
    ...structuredClone(doctorJson),
    blocks: { cta: { type: "newsletter", props: {} } },
    pages: [
      { slug: "home", sections: [{ type: "doctor-hero", props: {} }, { $ref: "cta", mode: "synced", props: null }] },
      { slug: "services", enabled: false, sections: [{ $ref: "cta", mode: "copy", props: { title: "own copy" } }] },
    ],
  });
  // A parsed document cannot hold a dangling $ref (the schema refuses it); only a draft mid-edit can.
  document.pages[0].sections.push({ $ref: "gone", mode: "synced", props: null });
  // The rules read the section types (and, for the media sections, their props: see `isEmptyMediaPage`).
  assert.deepEqual(
    resolvedPages(document).map((resolved) => ({ slug: resolved.slug, enabled: resolved.enabled, sections: resolved.sections.map(({ type }) => ({ type })) })),
    [
      { slug: "home", enabled: true, sections: [{ type: "doctor-hero" }, { type: "newsletter" }] },
      { slug: "services", enabled: false, sections: [{ type: "newsletter" }] },
    ],
  );
});

// --- prunableSlugs ---------------------------------------------------------------

const WITH_LEGAL: ReadonlySet<string> = new Set([...TYPES, "legal"]);

test("prunableSlugs: a document that serves every fixed route prunes only the [slug] placeholder", () => {
  const everyRoute = FIXED_ROUTE_SLUGS.map((slug) => page(slug, ["legal"]));
  assert.deepEqual(prunableSlugs(everyRoute, WITH_LEGAL), [PLACEHOLDER_SLUG]);
});

test("prunableSlugs: the fixed routes a document has no page for are pruned, in ROUTE_PATH order, before the placeholder", () => {
  const doctor = [
    page("home", ["doctor-hero"]),
    page("about", ["about-doctor"]),
    page("services", ["services"]),
    page("contact", ["prose"]),
    page("privacy", ["legal"]),
    page("terms", ["legal"]),
  ];
  assert.deepEqual(prunableSlugs(doctor, WITH_LEGAL), ["gallery", "cookies", PLACEHOLDER_SLUG]);
});

test("prunableSlugs: a disabled page is pruned whether or not it has a fixed route, once, ahead of the unroutable fixed routes", () => {
  const pages = [
    ...FIXED_ROUTE_SLUGS.filter((slug) => slug !== "gallery").map((slug) => page(slug, ["legal"])),
    page("services", ["services"], false),
    page("gallery", ["prose"], false),
  ];
  assert.deepEqual(prunableSlugs(pages, WITH_LEGAL), ["services", "gallery", PLACEHOLDER_SLUG]);
});

test("prunableSlugs: a fixed route with no section, or one the registry lacks, is pruned (its route calls notFound())", () => {
  const pages = [page("home", ["doctor-hero"]), page("about", ["about-header"]), page("privacy", []), page("terms", ["legal"])];
  const pruned = prunableSlugs(pages, WITH_LEGAL);
  assert.ok(pruned.includes("privacy"));
  assert.ok(pruned.includes("about"));
  assert.ok(!pruned.includes("terms"));
});

test("prunableSlugs never names home: it is the locale root, whether the page is disabled, empty or missing", () => {
  assert.ok(!prunableSlugs([page("home", ["doctor-hero"], false)], TYPES).includes("home"));
  assert.ok(!prunableSlugs([page("home", [])], TYPES).includes("home"));
  assert.ok(!prunableSlugs([], TYPES).includes("home"));
});

test("prunableSlugs never names a routable page, and names every fixed route the doctor example does not serve", () => {
  const pages = resolvedPages(parseContent(doctorJson));
  const pruned = new Set(prunableSlugs(pages, SECTION_TYPE_SET));
  const routable = new Set(routablePages(pages, SECTION_TYPE_SET).map((p) => p.slug));
  for (const slug of routable) assert.ok(!pruned.has(slug), `${slug} is routable and must be kept`);
  for (const slug of FIXED_ROUTE_SLUGS) {
    if (slug !== "home" && !routable.has(slug)) assert.ok(pruned.has(slug), `${slug} is not served and must be pruned`);
  }
  assert.ok(pruned.has(PLACEHOLDER_SLUG));
});

test("gallery (p33-15): a photo-gallery page is section-built; a 'gallery' section type is no registry type", () => {
  const registryTypes: ReadonlySet<string> = new Set(["photo-gallery", "prose"]); // the real SECTION_TYPE_SET has no "gallery"
  assert.equal(isSectionBuiltPage("gallery", [{ type: "photo-gallery" }], registryTypes), true);
  assert.equal(isSectionBuiltPage("gallery", [{ type: "photo-gallery" }, { type: "prose" }], registryTypes), true);
  assert.equal(isSectionBuiltPage("gallery", [{ type: "gallery" }], registryTypes), false);
  assert.equal(isSectionBuiltPage("gallery", [{ type: "gallery" }], SECTION_TYPE_SET), false);
  assert.equal(isSectionBuiltPage("gallery", [], registryTypes), false, "an empty page is not section-built");
  const pages = (types: string[]) => [{ slug: "gallery", enabled: true, sections: types.map((type) => ({ type })) }];
  assert.deepEqual(routablePages(pages(["photo-gallery"]), registryTypes), [{ slug: "gallery", path: "/gallery", sectionBuilt: true }]);
  assert.deepEqual(routablePages(pages(["gallery"]), registryTypes), [], "no layout to fall back to: not served");
  assert.deepEqual(routablePages([{ slug: "gallery", enabled: false, sections: [{ type: "photo-gallery" }] }], registryTypes), []);
});

test("a doctor page whose sections are all hidden or deleted is not served", () => {
  for (const slug of ["about", "contact", "gallery"]) {
    for (const emptied of ["hidden", "deleted"] as const) {
      const doc = parseContent(structuredClone(doctorJson));
      const target = doc.pages.find((p) => p.slug === slug);
      if (!target) {
        doc.pages.push({ slug, enabled: true, seo: null, nav: null, sections: [] });
      } else {
        target.sections = emptied === "hidden" ? target.sections.map((entry) => ({ ...entry, hidden: true })) : [];
      }
      const pages = resolvedPages(doc);
      assert.ok(!routablePages(pages, SECTION_TYPE_SET).some((p) => p.slug === slug), `${slug} (${emptied}): no nav link, no sitemap entry`);
      assert.ok(prunableSlugs(pages, SECTION_TYPE_SET).includes(slug), `${slug} (${emptied}): its built file is pruned`);
    }
  }
});

// --- a «Πολυμέσα» page with no items (DRK1112) ----------------------------------------------------------------------

const YOUTUBE = "https://www.youtube.com/watch?v=abcdefghijk";
const media = (type: string, props: Record<string, unknown> = {}) => ({ type, props });

test("isEmptyMediaPage: only media sections with no items; a link, another section type or no section at all is not empty", () => {
  const emptyRows = [
    media("video-list", { videos: [{ url: "", title: { el: "Γράψτε εδώ τον τίτλο", en: "" } }, { url: "https://example.org/not-youtube" }] }),
    media("episode-list", { shows: [{ label: "Spotify", href: "https://open.spotify.com/show/abcdefghijklmnop" }], episodes: [{ title: "x", href: "" }] }),
    media("audiobook", { title: { el: " ", en: "" }, body: "", kicker: { el: "", en: "" }, cover: " ", links: [{ label: "Spotify", href: "" }] }),
    media("social-links", { links: [{ label: "x", url: "javascript:alert(1)" }, { label: "y", url: "/relative" }] }),
  ];
  assert.equal(isEmptyMediaPage(emptyRows, {}), true, "no YouTube video, no episode link, no audiobook link, no profile and no usable link");
  assert.equal(isEmptyMediaPage([emptyRows[0]], {}), true);
  assert.equal(isEmptyMediaPage([], {}), false, "an empty page is the section-built rule's, not this one's");
  assert.equal(isEmptyMediaPage([...emptyRows, { type: "prose", props: {} }], {}), false, "a page with any other section is served");
  assert.equal(isEmptyMediaPage([...emptyRows.slice(0, 3), media("social-links")], { facebook: "https://www.facebook.com/x" }), false, "a profile of the site is an item");
  assert.equal(isEmptyMediaPage([...emptyRows.slice(0, 3), media("social-links", { links: [{ label: "", url: "https://www.facebook.com/x" }] })], {}), false);
  assert.equal(isEmptyMediaPage([media("video-list", { videos: [{ url: YOUTUBE }] })], {}), false, "one YouTube video");
  assert.equal(isEmptyMediaPage([media("episode-list", { episodes: [{ title: "", href: "https://example.org/e1" }] })], {}), false, "one episode with a link");
  assert.equal(isEmptyMediaPage([media("audiobook", { links: [{ label: "", href: "https://open.spotify.com/show/abcdefghijklmnop" }] })], {}), false, "one audiobook link");
  assert.equal(isEmptyMediaPage([media("social-links")], undefined), false, "a caller that does not know the socials never drops the page");
  assert.equal(isEmptyMediaPage([{ type: "video-list" }], {}), true, "a section with no props has no items");
});

test("isEmptyMediaPage: an audiobook with a link, a cover, or a title, body or kicker in any language is not empty (the section draws it)", () => {
  const blank = { title: { el: "", en: "" }, body: { el: "", en: "" }, kicker: { el: "", en: "" }, links: [{ label: "Spotify", href: "" }] };
  assert.equal(isEmptyMediaPage([media("audiobook", blank)], {}), true, "the blank audiobook is empty");
  const kinds: Record<string, Record<string, unknown>> = {
    link: { links: [{ label: "", href: "https://example.org/audiobook" }] },
    cover: { cover: "content/media/client/cover.png" },
    "title, greek only": { title: { el: "Ηχητικό βιβλίο", en: "" } },
    "title, english only": { title: { el: "", en: "Audiobook" } },
    "title, resolved": { title: "Audiobook" },
    "body, english only": { body: { el: "", en: "Text" } },
    "kicker, greek only": { kicker: { el: "Νέο", en: "" } },
  };
  for (const [kind, props] of Object.entries(kinds)) {
    assert.equal(isEmptyMediaPage([media("audiobook", { ...blank, ...props })], {}), false, `an audiobook with only a ${kind} is drawn`);
  }
});

test("routablePages leaves out a media-only page with no items, and serves it once a link exists", () => {
  const types: ReadonlySet<string> = new Set(["video-list", "episode-list", "audiobook", "social-links", "prose"]);
  const waiting = { slug: "polymesa", enabled: true, sections: [media("video-list", { videos: [{ url: "" }] }), media("social-links")], socials: {} };
  assert.deepEqual(routablePages([waiting], types), []);
  const withVideo = { ...waiting, sections: [media("video-list", { videos: [{ url: YOUTUBE }] }), media("social-links")] };
  assert.deepEqual(routablePages([withVideo], types).map((entry) => entry.slug), ["polymesa"]);
  const withProfile = { ...waiting, socials: { instagram: "https://www.instagram.com/x" } };
  assert.deepEqual(routablePages([withProfile], types).map((entry) => entry.slug), ["polymesa"], "the site's own social link is enough");
  const withText = { ...waiting, sections: [...waiting.sections, { type: "prose", props: {} }] };
  assert.deepEqual(routablePages([withText], types).map((entry) => entry.slug), ["polymesa"], "another section keeps the page");
  assert.deepEqual(dynamicRouteSlugs([waiting], types), [], "no route is built for it");
});

test("a new «Πολυμέσα» page is not served, not in the menu and not in the sitemap until it has a link; his page stays off when disabled", () => {
  const base = parseContent(structuredClone(doctorJson));
  const added = addPage(base, { slug: "polymesa", title: "Πολυμέσα", kind: "media" });
  const readers = createReaders(added, { assertSample: false });
  assert.equal(routablePages(resolvedPages(added), SECTION_TYPE_SET).some((entry) => entry.slug === "polymesa"), false);
  assert.equal(readers.getNav("el").routableSlugs.has("polymesa"), false, "the menu never lists it");
  assert.equal(JSON.stringify(readers.getNav("el").header).includes("polymesa"), false);

  const withVideo = structuredClone(added);
  const mediaPage = withVideo.pages.find((entry) => entry.slug === "polymesa")!;
  (mediaPage.sections[0] as unknown as { props: { videos: { url: string }[] } }).props.videos[0].url = YOUTUBE;
  assert.equal(routablePages(resolvedPages(withVideo), SECTION_TYPE_SET).some((entry) => entry.slug === "polymesa"), true);
  const servedReaders = createReaders(withVideo, { assertSample: false });
  assert.equal(servedReaders.getNav("el").routableSlugs.has("polymesa"), true);
  assert.equal(JSON.stringify(servedReaders.getNav("el").header).includes("polymesa"), true, "the menu lists it with a link");

  mediaPage.enabled = false;
  assert.equal(routablePages(resolvedPages(withVideo), SECTION_TYPE_SET).some((entry) => entry.slug === "polymesa"), false, "enabled:false stays off, links or not");
});
