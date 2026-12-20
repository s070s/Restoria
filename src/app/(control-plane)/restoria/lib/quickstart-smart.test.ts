import assert from "node:assert/strict";
import { test } from "node:test";
import { layoutDrawsPortrait } from "./quickstart-design";
import { applySmartInclusion, diffPlaces, factsOf, list, pageBySlug, pagesOf, rec, sectionsOf, sectionsOfType, type Doc } from "./quickstart-smart";
import { makeDocument, type Entry } from "./quickstart-test-fixture";
import { engineRoot } from "./sites";
import { exampleSeed } from "./site-seeds";

/** The smart table (plan §3.2), one row at a time, on the doctor example. */

function example(): Doc {
  return structuredClone(exampleSeed("doctor", engineRoot()).content) as unknown as Doc;
}

const NAME: Record<string, Entry> = { "doctor.name": "Δρ. Άννα Παπά", "doctor.specialty": "Dermatology" };

function smart(entries: Record<string, Entry>, mode: "create" | "update" = "create", design: { home?: string } = {}): Doc {
  return applySmartInclusion(example(), makeDocument({ ...NAME, ...entries }), { mode, design });
}

const slugs = (content: Doc) => pagesOf(content).map((page) => String(page.slug));
const types = (content: Doc, slug: string) => sectionsOf(pageBySlug(content, slug) ?? {}).map((section) => String(section.type));

test("about: no biography and no list removes the page; any of them keeps it", () => {
  assert.equal(slugs(smart({})).includes("about"), false);
  assert.equal(slugs(smart({ "doctor.bio": "Βιογραφικό." })).includes("about"), true);
  assert.equal(slugs(smart({ "about.education.1.title": "Σχολή" })).includes("about"), true);
});

test("an empty credentials, insurance, expertise or cv list removes its section everywhere", () => {
  const bare = smart({ "doctor.bio": "x" });
  for (const type of ["credentials", "insurance", "expertise", "cv"]) assert.equal(sectionsOfType(bare, type).length, 0, type);
  const kept = smart({ "doctor.bio": "x", "about.credentials.1.title": "t", "about.insurance.1": "ΕΟΠΥΥ", "about.expertise.1": "e", "about.publications.1.title": "p" });
  for (const type of ["credentials", "insurance", "expertise", "cv"]) assert.ok(sectionsOfType(kept, type).length > 0, type);
});

test("no services removes the page, the home section and the header group; a service keeps them", () => {
  const none = smart({});
  assert.equal(slugs(none).includes("services"), false);
  assert.equal(sectionsOfType(none, "services").length, 0);
  assert.equal(list(rec(rec(none.site).header).groups).some((group) => rec(group).key === "services"), false);
  const some = smart({ "services.1.name": "Εξέταση" });
  assert.equal(slugs(some).includes("services"), true);
  assert.ok(sectionsOfType(some, "services").length > 0);
});

test("faq items add a faq section on home before the tail, once; none removes it", () => {
  const entries = { "faq.1.question": "Ερώτηση;", "faq.1.answer": "Απάντηση." };
  const added = smart(entries);
  const home = types(added, "home");
  assert.equal(home.filter((type) => type === "faq").length, 1);
  const tail = ["contact-details", "contact-form", "map-embed", "presence-links", "legal", "cal-booking"];
  const firstTail = home.findIndex((type) => tail.includes(type));
  assert.ok(firstTail === -1 || home.indexOf("faq") < firstTail, "before the tail: " + home.join(","));
  const again = applySmartInclusion(added, makeDocument({ ...NAME, ...entries }), { mode: "create" });
  assert.deepEqual(again, added, "idempotent");
  assert.equal(sectionsOfType(applySmartInclusion(added, makeDocument(NAME), { mode: "create" }), "faq").length, 0);
});

test("reviews: unpublished or without an average gives no rating; no items removes the strip", () => {
  assert.equal(smart({ "reviews.publish": "false", "reviews.average": "4.5" }).rating, null);
  assert.equal(smart({ "reviews.publish": "true" }).rating, null);
  const withRating = smart({ "reviews.publish": "true", "reviews.average": "4.5", "reviews.count": "10" });
  assert.equal(rec(withRating.rating).average, 4.5);
  assert.equal(sectionsOfType(withRating, "reviews-strip").length, 0, "no items: no strip");
  const withItems = smart({ "reviews.publish": "true", "reviews.average": "4.5", "reviews.items.1.author": "Α", "reviews.items.1.text": "Ωραία", "reviews.items.1.stars": "5" });
  assert.ok(sectionsOfType(withItems, "reviews-strip").length > 0);
  assert.equal(list(rec(withItems.rating).featuredReviews).length, 1);
});

test("media adds the «Πολυμέσα» page with only the lists that have data, and does not add it twice", () => {
  const added = smart({ "media.videos.1.url": "https://www.youtube.com/watch?v=abcdefghijk", "media.videos.1.title": "Βίντεο" });
  assert.deepEqual(types(added, "media"), ["video-list"]);
  const again = applySmartInclusion(added, makeDocument({ ...NAME, "media.videos.1.url": "https://www.youtube.com/watch?v=abcdefghijk", "media.videos.1.title": "Βίντεο" }), { mode: "create" });
  assert.equal(slugs(again).filter((slug) => slug === "media").length, 1);
  assert.equal(slugs(smart({})).includes("media"), false);
});

test("media.audio rows become links of the audiobook section after its own link, play on the page and add the media page", () => {
  const audio = {
    "media.audio.1.title": "Spotify",
    "media.audio.1.url": "https://open.spotify.com/show/abcdefghijklmnop",
    "media.audio.2.title": "SoundCloud",
    "media.audio.2.url": "https://soundcloud.com/iatreio-mavridi/episode-1",
    "media.audio.3.title": "Χωρίς σύνδεσμο",
  };
  const only = smart(audio);
  assert.deepEqual(types(only, "media"), ["audiobook"], "audio alone makes the page and the audiobook section");
  const props = rec(sectionsOfType(only, "audiobook")[0].section.props);
  assert.deepEqual(list(props.links), [
    { label: "Spotify", href: "https://open.spotify.com/show/abcdefghijklmnop" },
    { label: "SoundCloud", href: "https://soundcloud.com/iatreio-mavridi/episode-1" },
  ], "a row with no link is not a link");
  assert.equal(props.playInPage, true);

  const both = smart({ ...audio, "media.audiobook.title": "Ο οδηγός", "media.audiobook.url": "https://example.org/book" });
  const bothLinks = list(rec(sectionsOfType(both, "audiobook")[0].section.props).links);
  assert.deepEqual(bothLinks[0], { label: "Ο οδηγός", href: "https://example.org/book" });
  assert.equal(bothLinks.length, 3);

  const plain = smart({ "media.audiobook.title": "Ο οδηγός", "media.audiobook.url": "https://example.org/book" });
  assert.equal(rec(sectionsOfType(plain, "audiobook")[0].section.props).playInPage, undefined, "no players: the switch is not set");
  assert.equal(factsOf(makeDocument({ ...NAME, ...audio })).audio, true);
  assert.equal(factsOf(makeDocument({ ...NAME, "media.audio.1.title": "Μόνο τίτλος" })).audio, false);
});

test("an update keeps the audiobook's other settings, shows a hidden one and switches the players on", () => {
  const first = smart({ "media.audiobook.title": "Ο οδηγός", "media.audiobook.url": "https://example.org/book" });
  const { section } = sectionsOfType(first, "audiobook")[0];
  rec(section.props).body = { el: "Κείμενο", en: "Text" };
  section.hidden = true;
  const updated = applySmartInclusion(first, makeDocument({ ...NAME, "media.audiobook.title": "Ο οδηγός", "media.audiobook.url": "https://example.org/book", "media.audio.1.url": "https://open.spotify.com/episode/abcdefghijklmnop" }), { mode: "update" });
  const next = sectionsOfType(updated, "audiobook")[0].section;
  assert.equal(next.hidden, undefined);
  assert.deepEqual(rec(next.props).body, { el: "Κείμενο", en: "Text" });
  assert.equal(rec(next.props).playInPage, true);
  assert.equal(list(rec(next.props).links).length, 2);
});

test("an update that writes audio rows keeps the store links of an audiobook without the switch, appends the rows and switches it on", () => {
  const first = smart({ "media.audiobook.title": "Ο οδηγός", "media.audiobook.url": "https://example.org/book" });
  const { section } = sectionsOfType(first, "audiobook")[0];
  rec(section.props).links = [
    { label: "Ο οδηγός", href: "https://example.org/book" },
    { label: "Audible", href: "https://www.audible.com/pd/x" },
    { label: "Storytel", href: "https://www.storytel.com/x" },
  ];
  delete rec(section.props).playInPage;
  const entries = { "media.audiobook.title": "Ο οδηγός", "media.audiobook.url": "https://example.org/book", "media.audio.1.title": "Spotify", "media.audio.1.url": "https://open.spotify.com/show/abcdefghijklmnop" };
  const updated = applySmartInclusion(first, makeDocument({ ...NAME, ...entries }), { mode: "update" });
  const props = rec(sectionsOfType(updated, "audiobook")[0].section.props);
  assert.deepEqual(list(props.links).map((link) => rec(link).href), ["https://example.org/book", "https://www.audible.com/pd/x", "https://www.storytel.com/x", "https://open.spotify.com/show/abcdefghijklmnop"]);
  assert.equal(props.playInPage, true);
  assert.deepEqual(diffPlaces(first, updated).removed, [], "the kept links are not reported as removed");
});

test("an update that clears the book's own link («Διαγραφή») drops it, and an audio row already among the links is not added twice", () => {
  const first = smart({ "media.audiobook.title": "Ο οδηγός", "media.audiobook.url": "https://example.org/book" });
  const { section } = sectionsOfType(first, "audiobook")[0];
  const storeLinks = [
    { label: "Ο οδηγός", href: "https://example.org/book" },
    { label: "Audible", href: "https://www.audible.com/pd/x" },
  ];
  rec(section.props).links = storeLinks;
  delete rec(section.props).playInPage;
  const spotify = "https://open.spotify.com/show/abcdefghijklmnop";
  const cleared = { "media.audiobook.title": "Ο οδηγός", "media.audio.1.title": "Spotify", "media.audio.1.url": spotify };
  const written = new Set(["media.audiobook.url", "media.audio.1.title", "media.audio.1.url"]);
  const updated = applySmartInclusion(first, makeDocument({ ...NAME, ...cleared }), { mode: "update", written });
  const links = list(rec(sectionsOfType(updated, "audiobook")[0].section.props).links).map((link) => rec(link).href);
  assert.deepEqual(links, ["https://www.audible.com/pd/x", spotify], "the cleared own link is gone, the store link is kept");

  rec(section.props).links = storeLinks;
  const same = { "media.audiobook.title": "Ο οδηγός", "media.audio.1.title": "Βιβλίο", "media.audio.1.url": "https://example.org/book" };
  const again = applySmartInclusion(first, makeDocument({ ...NAME, ...same }), { mode: "update", written: new Set(["media.audio.1.title", "media.audio.1.url"]) });
  const kept = list(rec(sectionsOfType(again, "audiobook")[0].section.props).links).map((link) => rec(link).href);
  assert.deepEqual(kept, ["https://example.org/book", "https://www.audible.com/pd/x"], "the book's own address is not added again as a row");
});

test("no gallery removes the page; no hours empties the hours; no address and no coordinates removes the map", () => {
  assert.equal(slugs(smart({})).includes("gallery"), false);
  assert.deepEqual(rec(smart({}).contact).hours, []);
  assert.ok(list(rec(smart({ "hours.monday": "09:00-14:00" }).contact).hours).length > 0, "hours the file gives are not emptied");
  assert.equal(sectionsOfType(smart({}), "map-embed").length, 0);
  assert.ok(sectionsOfType(smart({ "contact.street": "Οδός 1" }), "map-embed").length > 0);
  assert.ok(sectionsOfType(smart({ "contact.lat": "40.1", "contact.lng": "22.1" }), "map-embed").length > 0);
});

test("no presence link removes presence-links", () => {
  assert.equal(sectionsOfType(smart({}), "presence-links").length, 0);
  assert.ok(sectionsOfType(smart({ "links.google": "https://g.page/test" }), "presence-links").length > 0);
});

test("booking: Cal.com gives the section and a header button; else DoctorAnytime; else none", () => {
  const cal = smart({ "booking.calcomUser": "u", "booking.calcomEvent": "e" });
  assert.ok(types(cal, "contact").includes("cal-booking"));
  assert.ok(rec(rec(rec(cal.site).header).cta).href);
  const dat = smart({ "links.doctoranytime": "https://www.doctoranytime.gr/giatros/test" });
  assert.equal(rec(rec(rec(dat.site).header).cta).href, "", "the header button follows the DoctorAnytime link, it holds no copy of it (UX-009)");
  assert.equal(types(dat, "contact").includes("cal-booking"), false);
  assert.equal(rec(rec(smart({}).site).header).cta, null);
});

test("UXF2-B6-E review: with Cal.com the header button goes to the contact page, so that page's booking band (a link to itself) goes", () => {
  assert.ok(types(example(), "contact").includes("cta-band"), "the example's contact page has a booking band");
  const cal = smart({ "booking.calcomUser": "u", "booking.calcomEvent": "e" });
  assert.equal(rec(rec(rec(cal.site).header).cta).href, "/contact");
  assert.equal(types(cal, "contact").includes("cta-band"), false);
  const dat = smart({ "links.doctoranytime": "https://www.doctoranytime.gr/giatros/test" });
  assert.ok(types(dat, "contact").includes("cta-band"), "a DoctorAnytime booking link keeps the band");
});

test("newsletter and announcement follow their facts", () => {
  assert.equal(rec(rec(smart({}).site).footer).newsletter, null);
  assert.equal(rec(rec(rec(smart({ "newsletter.enabled": "true", "newsletter.title": "Ενημέρωση" }).site).footer).newsletter).enabled, true);
  assert.equal(rec(smart({}).announcement).enabled, false);
  const announced = smart({ "announcement.message": "Κλειστά", "announcement.tone": "warning" });
  assert.equal(rec(announced.announcement).enabled, true);
  assert.equal(rec(announced.announcement).tone, "warning");
});

test("no portrait: portrait props are empty and the hero layout draws none, unless the file names the layout", () => {
  const bare = smart({});
  for (const { section } of sectionsOfType(bare, "doctor-hero")) {
    assert.equal(rec(section.props).portrait, null);
    assert.equal(layoutDrawsPortrait(String(rec(section.props).layout ?? "centered")), false);
  }
  const forced = structuredClone(example());
  const hero = sectionsOfType(forced, "doctor-hero")[0].section;
  rec(hero.props).layout = "split";
  const fixed = applySmartInclusion(forced, makeDocument(NAME), { mode: "create" });
  assert.equal(layoutDrawsPortrait(String(rec(sectionsOfType(fixed, "doctor-hero")[0].section.props).layout)), false);
  const named = applySmartInclusion(forced, makeDocument(NAME), { mode: "create", design: { home: "split" } });
  assert.equal(rec(sectionsOfType(named, "doctor-hero")[0].section.props).layout, "split");
});

test("no hero photo and no logo are empty; the example's share cards go on create only; empty header groups are removed", () => {
  const created = smart({});
  assert.equal(rec(created.identity).logo, null);
  assert.equal(rec(sectionsOfType(created, "doctor-hero")[0].section.props).background, null);
  assert.ok(pagesOf(created).every((page) => rec(page.seo).ogImage === null || page.seo === null || page.seo === undefined));
  const updated = smart({}, "update");
  assert.ok(pagesOf(updated).some((page) => typeof rec(page.seo).ogImage === "string"), "an update leaves the cards");
  const groups = list(rec(rec(created.site).header).groups).map((group) => rec(group).key);
  for (const page of pagesOf(created)) {
    const group = rec(page.nav).group;
    if (group) assert.ok(groups.includes(group), `the group ${String(group)} resolves`);
  }
});

test("places: the difference of two documents names the pages and sections added and removed", () => {
  const before = smart({ "faq.1.question": "Ε;", "faq.1.answer": "Α." });
  const after = smart({});
  const { added, removed } = diffPlaces(before, after);
  assert.deepEqual(added, []);
  assert.ok(removed.some((place) => place.sectionType === "faq"));
  assert.equal(factsOf(makeDocument({ "faq.1.question": "Ε;" })).faq, true);
});
