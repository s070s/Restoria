import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { parseContent, type Content } from "@/lib/schema";
import { bindBundle, fillContent } from "./quickstart-bind";
import { diffDocuments, groupOfKey, planUpdate, siteToDocument, templateKey, type SiteExtras } from "./quickstart-update";
import { photoNamer } from "./quickstart-server";
import { applySmartInclusion, list, pagesOf, propsOf, rec, sectionsOf, sectionsOfType, type Doc } from "./quickstart-smart";
import { fullDocument, makeDocument } from "./quickstart-test-fixture";
import type { QuickstartDocument } from "./quickstart-types";
import { isRecord } from "./is-record";
import { engineRoot } from "./sites";
import { exampleSeed, presetSeed } from "./site-seeds";
import { parseClientPreset } from "./client-preset";

/** The pure half of the update: site → document, the diff rules and the merge. */

function siteFromFull(): { content: ReturnType<typeof parseContent>; extras: SiteExtras } {
  const bundle = fullDocument();
  const bound = bindBundle(bundle, { folder: "dr-test", listName: "x" }, null);
  const parsed = parseClientPreset(bound.preset);
  assert.ok(parsed.ok);
  if (!parsed.ok) throw new Error("preset");
  const seeded = presetSeed(parsed.preset, engineRoot());
  const content = bound.prepare(seeded.content, { photoPath: (name) => (name ? `content/media/client/${name}` : null) });
  const extras: SiteExtras = { labels: "el", folder: "dr-test", listName: "x", photoName: (path) => path.split("/").pop() ?? "" };
  return { content, extras };
}

test("the site's own document holds what the file wrote", () => {
  const { content, extras } = siteFromFull();
  const document = siteToDocument(content, extras);
  const value = (key: string) => document.values.get(key);
  assert.deepEqual(value("doctor.name"), { el: "Δρ. Μαρία Βλαχοπούλου", en: "Dr. Maria Vlachopoulou" });
  assert.equal(value("doctor.specialty"), "Dermatology");
  assert.equal(value("contact.phone"), "2310 555 010");
  assert.equal(value("hours.wednesday"), "closed");
  assert.equal(value("hours.monday"), "09:00-14:00, 17:00-20:00");
  assert.deepEqual(value("services.2.name"), { el: "Θεραπεία ακμής", en: "Acne treatment" });
  assert.equal(value("faq.1.answer") !== undefined, true);
  assert.equal(value("gallery.1.photo"), "gallery-1.png");
  assert.equal(value("legal.vatNumber"), "123456789");
  assert.equal(value("site.languages"), "el-en");
});

/** The full file plus two audio players (the test fixture has none), with or without the audiobook's own link. */
function siteWithAudio(ownLink: boolean): { content: ReturnType<typeof parseContent>; extras: SiteExtras } {
  const bundle = fullDocument();
  const { values } = bundle.document;
  if (!ownLink) values.delete("media.audiobook.url");
  values.set("media.audio.1.title", "Spotify");
  values.set("media.audio.1.url", "https://open.spotify.com/show/abcdefghijklmnop");
  values.set("media.audio.2.title", "SoundCloud");
  values.set("media.audio.2.url", "https://soundcloud.com/iatreio-mavridi/episode-1");
  const bound = bindBundle(bundle, { folder: "dr-test", listName: "x" }, null);
  const parsed = parseClientPreset(bound.preset);
  assert.ok(parsed.ok);
  if (!parsed.ok) throw new Error("preset");
  const content = bound.prepare(presetSeed(parsed.preset, engineRoot()).content, { photoPath: (name) => (name ? `content/media/client/${name}` : null) });
  return { content, extras: { labels: "el", folder: "dr-test", listName: "x", photoName: (path) => path.split("/").pop() ?? "" } };
}

test("the media.audio rows and the audiobook's own link come back from the site as the file wrote them, and play on the page", () => {
  const { content, extras } = siteWithAudio(true);
  const audiobook = sectionsOfType(content as unknown as Doc, "audiobook")[0].section;
  assert.equal(rec(audiobook.props).playInPage, true, "the file's players play on the page");
  assert.equal(list(rec(audiobook.props).links).length, 3, "the audiobook's own link, then the two players");
  const document = siteToDocument(content, extras);
  assert.equal(document.values.get("media.audiobook.url"), "https://example.org/audiobook");
  assert.equal(document.values.get("media.audio.1.title"), "Spotify");
  assert.equal(document.values.get("media.audio.1.url"), "https://open.spotify.com/show/abcdefghijklmnop");
  assert.equal(document.values.get("media.audio.2.title"), "SoundCloud");
  assert.equal(document.values.get("media.audio.2.url"), "https://soundcloud.com/iatreio-mavridi/episode-1");
  assert.equal(document.values.has("media.audio.3.url"), false, "no row past the file's two");
  const plan = planUpdate({ content, current: document, file: document, clear: new Set(), existingPhotoPaths: new Map(), photoPathFor: () => null });
  assert.equal(plan.empty, true, "the exported file fed back changes nothing");
});

test("players alone: the audiobook section has no own link, they export as media.audio and update changes nothing", () => {
  const { content, extras } = siteWithAudio(false);
  const document = siteToDocument(content, extras);
  assert.equal(document.values.has("media.audiobook.url"), false);
  assert.equal(document.values.get("media.audio.1.url"), "https://open.spotify.com/show/abcdefghijklmnop");
  assert.equal(document.values.get("media.audio.2.title"), "SoundCloud");
  const plan = planUpdate({ content, current: document, file: document, clear: new Set(), existingPhotoPaths: new Map(), photoPathFor: () => null });
  assert.equal(plan.empty, true);
});

/** The full file with three store buttons on the audiobook (the book's own link first) and the switch off, as a site made by hand has it. */
function siteWithStoreButtons(): { content: ReturnType<typeof parseContent>; extras: SiteExtras } {
  const { content, extras } = siteFromFull();
  const doc = structuredClone(content) as unknown as Doc;
  const props = rec(sectionsOfType(doc, "audiobook")[0].section.props);
  props.links = [
    { label: "Ηχητικό βιβλίο", href: "https://example.org/audiobook" },
    { label: "Google Play", href: "https://play.google.com/store/audiobooks/details?id=1" },
    { label: "Audible", href: "https://www.audible.com/pd/1" },
  ];
  delete props.playInPage;
  return { content: parseContent(doc), extras };
}

test("a store audiobook without the switch exports only its own link, and an update that changes its title keeps its buttons and leaves the switch unset", () => {
  const { content, extras } = siteWithStoreButtons();
  const current = siteToDocument(content, extras);
  assert.equal(current.values.get("media.audiobook.url"), "https://example.org/audiobook");
  assert.equal(current.values.has("media.audio.1.url"), false, "the other buttons are not players: no media.audio rows without the switch");
  const file = makeDocument({ "media.audiobook.title": ["Νέος τίτλος", "New title"] });
  const plan = planUpdate({ content, current, file, clear: new Set(), existingPhotoPaths: new Map(), photoPathFor: () => null });
  assert.equal(plan.empty, false);
  const next = rec(sectionsOfType(plan.content as unknown as Doc, "audiobook")[0].section.props);
  assert.deepEqual(next.title, { el: "Νέος τίτλος", en: "New title" });
  assert.deepEqual(list(next.links).map((link) => rec(link).href), [
    "https://example.org/audiobook",
    "https://play.google.com/store/audiobooks/details?id=1",
    "https://www.audible.com/pd/1",
  ]);
  assert.notEqual(next.playInPage, true, "the switch stays unset");
});

test("the export writes at most 20 audio rows, and only with the switch on", () => {
  const { content, extras } = siteWithAudio(true);
  const doc = structuredClone(content) as unknown as Doc;
  const props = rec(sectionsOfType(doc, "audiobook")[0].section.props);
  props.links = [
    { label: "Ηχητικό βιβλίο", href: "https://example.org/audiobook" },
    ...Array.from({ length: 25 }, (_, index) => ({ label: `Show ${index + 1}`, href: `https://open.spotify.com/show/abcdefghij${String(index).padStart(2, "0")}` })),
  ];
  const document = siteToDocument(parseContent(doc), extras);
  assert.equal(document.values.has("media.audio.20.url"), true);
  assert.equal(document.values.has("media.audio.21.url"), false, "capped at 20");
});

test("a players-only section is told by its first link's address, not its label: a first link that is a player is a player", () => {
  const { content, extras } = siteWithAudio(false);
  const doc = structuredClone(content) as unknown as Doc;
  const props = rec(sectionsOfType(doc, "audiobook")[0].section.props);
  const title = rec(props.title).el;
  // Players alone, and the first one is even labelled with the book's title: still a player (its address is allow-listed).
  props.links = [{ label: title, href: "https://open.spotify.com/show/abcdefghijklmnop" }, { label: "SoundCloud", href: "https://soundcloud.com/iatreio-mavridi/episode-1" }];
  const players = siteToDocument(parseContent(doc), extras);
  assert.equal(players.values.has("media.audiobook.url"), false);
  assert.equal(players.values.get("media.audio.1.url"), "https://open.spotify.com/show/abcdefghijklmnop");
  assert.equal(players.values.get("media.audio.2.url"), "https://soundcloud.com/iatreio-mavridi/episode-1");
  // The book's own link: not a player address, so it is the first link even when its label is not the title.
  props.links = [{ label: "Store", href: "https://example.org/audiobook" }, { label: "Spotify", href: "https://open.spotify.com/show/abcdefghijklmnop" }];
  const withOwn = siteToDocument(parseContent(doc), extras);
  assert.equal(withOwn.values.get("media.audiobook.url"), "https://example.org/audiobook");
  assert.equal(withOwn.values.get("media.audio.1.url"), "https://open.spotify.com/show/abcdefghijklmnop");
  assert.equal(withOwn.values.has("media.audio.2.url"), false);
});

test("changing one audio link updates the audiobook section's links and keeps its other settings", () => {
  const { content, extras } = siteWithAudio(true);
  const doc = structuredClone(content) as unknown as Doc;
  const props = rec(sectionsOfType(doc, "audiobook")[0].section.props);
  props.body = { el: "Κείμενο", en: "Text" };
  const edited = parseContent(doc);
  const current = siteToDocument(edited, extras);
  const file = makeDocument({ "media.audio.2.url": "https://soundcloud.com/iatreio-mavridi/episode-2" });
  const plan = planUpdate({ content: edited, current, file, clear: new Set(), existingPhotoPaths: new Map(), photoPathFor: () => null });
  assert.equal(plan.empty, false);
  const next = rec(sectionsOfType(plan.content as unknown as Doc, "audiobook")[0].section.props);
  assert.deepEqual(list(next.links).map((link) => rec(link).href), [
    "https://example.org/audiobook",
    "https://open.spotify.com/show/abcdefghijklmnop",
    "https://soundcloud.com/iatreio-mavridi/episode-2",
  ]);
  assert.deepEqual(next.body, { el: "Κείμενο", en: "Text" });
  assert.equal(next.playInPage, true);
});

test("an unchanged site against its own document is an empty plan that writes nothing", () => {
  const { content, extras } = siteFromFull();
  const document = siteToDocument(content, extras);
  const plan = planUpdate({ content, current: document, file: document, clear: new Set(), existingPhotoPaths: new Map(), photoPathFor: () => null });
  assert.equal(plan.empty, true);
  assert.equal(plan.content, content);
  assert.deepEqual(plan.diff.addedPlaces, []);
});

test("diff rules: absent is untouched, empty is only listed unless ticked, design and site are ignored", () => {
  const { content, extras } = siteFromFull();
  const current = siteToDocument(content, extras);
  const file = makeDocument({ "contact.phone": "2310 000 111", "contact.email": "", "doctor.bio": ["Νέο βιογραφικό.", "New bio."], "site.folder": "elsewhere", "handover.domain": "x.gr", "handover.cloudflareAccountId": "0123456789abcdef0123456789abcdef" }, { style: "bold" });
  const { diff, merged, written } = diffDocuments(current, file, new Set());
  assert.deepEqual(diff.changed.map((field) => field.key + ":" + field.locale).sort(), ["contact.phone:null", "doctor.bio:el", "doctor.bio:en", "handover.domain:null"]);
  assert.deepEqual(diff.emptied.map((field) => field.key), ["contact.email"]);
  assert.deepEqual(diff.ignored.map((field) => field.key).sort(), ["design.style", "handover.cloudflareAccountId", "site.folder"]);
  assert.deepEqual(written.sort(), ["contact.phone", "doctor.bio", "handover.domain"]);
  assert.equal(merged.values.get("contact.email"), current.values.get("contact.email"));
  const ticked = diffDocuments(current, file, new Set(["contact.email"]));
  assert.ok(ticked.written.includes("contact.email"));
  assert.equal(ticked.merged.values.get("contact.email"), "");
});

test("a locale the file does not hold is never compared or emptied", () => {
  const { content, extras } = siteFromFull();
  const current = siteToDocument(content, extras);
  const file = makeDocument({ "doctor.bio": "Μόνο ελληνικά." }, {}, ["el"]);
  const { diff } = diffDocuments(current, file, new Set());
  assert.deepEqual(diff.emptied, [], "English is not in this file");
  assert.deepEqual(diff.changed.map((field) => field.locale), [null], "a plain text is the Greek one, with no locale named");
});

test("a changed group is written alone: other groups keep whatever the site holds beyond the file", () => {
  const { content, extras } = siteFromFull();
  const doc = structuredClone(content) as unknown as Doc;
  rec(rec(doc.contact).socials).tiktok = "https://www.tiktok.com/@kept";
  const edited = parseContent(doc);
  const current = siteToDocument(edited, extras);
  const file = makeDocument({ "doctor.registrationNo": "ΙΣΘ 9999" });
  const plan = planUpdate({ content: edited, current, file, clear: new Set(), existingPhotoPaths: new Map(), photoPathFor: () => null });
  assert.equal(plan.empty, false);
  assert.equal(plan.content.contact.socials.tiktok, "https://www.tiktok.com/@kept");
  assert.deepEqual([...plan.groups], ["doctor"]);
});

test("a repeat item matches by index and keeps its exported slug and the properties the file cannot name", () => {
  const { content, extras } = siteFromFull();
  const doc = structuredClone(content) as unknown as Doc;
  const services = (rec(doc.practice).services as Doc[]);
  services[0].icon = "content/media/services/kept-icon.svg";
  const edited = parseContent(doc);
  const current = siteToDocument(edited, extras);
  const slug = String(current.values.get("services.1.slug"));
  const file = makeDocument({ "services.1.name": ["Άλλο όνομα", "Other name"], "services.1.slug": slug });
  const plan = planUpdate({ content: edited, current, file, clear: new Set(), existingPhotoPaths: new Map(), photoPathFor: () => null });
  const first = plan.content.practice.services[0];
  assert.equal(first.slug, slug);
  assert.equal(first.icon, "content/media/services/kept-icon.svg");
  assert.equal(first.name.el, "Άλλο όνομα");
});

// ---- the cover photo's blur (DRK1112, `practice.heroBlur`) --------------------------------------------------------------

const heroProps = (content: unknown): Doc => propsOf(sectionsOfType(content as Doc, "doctor-hero")[0].section);

test("hero blur: a file's strength is stored next to the photo, none and anything else store nothing", () => {
  const created = (blur: string | null): Doc => {
    const bundle = fullDocument();
    bundle.document.header.design.home = "centered";
    if (blur !== null) bundle.document.values.set("practice.heroBlur", blur);
    else bundle.document.values.delete("practice.heroBlur");
    const bound = bindBundle(bundle, { folder: "dr-test", listName: "x" }, null);
    const parsed = parseClientPreset(bound.preset);
    assert.ok(parsed.ok);
    if (!parsed.ok) throw new Error("preset");
    return heroProps(bound.prepare(presetSeed(parsed.preset, engineRoot()).content, { photoPath: (name) => (name ? `content/media/client/${name}` : null) }));
  };
  assert.equal(created("soft").backgroundBlur, "soft");
  assert.equal(created("strong").backgroundBlur, "strong");
  for (const none of ["none", "", "bogus", null]) assert.ok(!("backgroundBlur" in created(none)), `${none}: the photo as it is`);
  assert.equal(created("soft").background, "content/media/client/hero.jpg", "the photo is stored as it is; the server makes the copy after the site exists");
  assert.ok(!("backgroundSource" in created("soft")));
});

test("hero blur: the site exports the photo the owner chose and the strength, never the blurred copy", () => {
  const { content, extras } = siteFromFull();
  const doc = structuredClone(content) as unknown as Doc;
  Object.assign(heroProps(doc), { background: "content/media/hero/hero-blur-soft.jpg", backgroundSource: "content/media/client/hero.jpg", backgroundBlur: "soft" });
  const document = siteToDocument(parseContent(doc), extras);
  assert.equal(document.values.get("practice.heroPhoto"), "hero.jpg");
  assert.equal(document.values.get("practice.heroBlur"), "soft");
  delete heroProps(doc).backgroundBlur;
  delete heroProps(doc).backgroundSource;
  heroProps(doc).background = "content/media/client/hero.jpg";
  const plain = siteToDocument(parseContent(doc), extras);
  assert.equal(plain.values.get("practice.heroPhoto"), "hero.jpg");
  assert.ok(!plain.values.has("practice.heroBlur"), "no blur exports no value, like any empty field");
});

test("hero blur: an unchanged blurred site is an empty plan, a changed strength writes only the strength, a new photo drops the old source", () => {
  const { content, extras } = siteFromFull();
  const doc = structuredClone(content) as unknown as Doc;
  Object.assign(heroProps(doc), { background: "content/media/hero/hero-blur-soft.jpg", backgroundSource: "content/media/client/hero.jpg", backgroundBlur: "soft" });
  const blurred = parseContent(doc);
  const current = siteToDocument(blurred, extras);
  const existing = new Map([["hero.jpg", "content/media/client/hero.jpg"]]);
  const same = planUpdate({ content: blurred, current, file: current, clear: new Set(), existingPhotoPaths: existing, photoPathFor: () => null });
  assert.equal(same.empty, true, "its own export changes nothing");

  const stronger = planUpdate({ content: blurred, current, file: makeDocument({ "practice.heroBlur": "strong" }), clear: new Set(), existingPhotoPaths: existing, photoPathFor: () => null });
  assert.deepEqual(stronger.diff.changed.map((field) => field.key), ["practice.heroBlur"]);
  assert.deepEqual(
    { background: heroProps(stronger.content).background, source: heroProps(stronger.content).backgroundSource, blur: heroProps(stronger.content).backgroundBlur },
    { background: "content/media/hero/hero-blur-soft.jpg", source: "content/media/client/hero.jpg", blur: "strong" },
    "the photo is left for the server to blur again",
  );

  const none = planUpdate({ content: blurred, current, file: makeDocument({ "practice.heroBlur": "none" }), clear: new Set(), existingPhotoPaths: existing, photoPathFor: () => null });
  assert.ok(!("backgroundBlur" in heroProps(none.content)), "none removes the strength");

  const other = planUpdate({ content: blurred, current, file: makeDocument({ "practice.heroPhoto": "other.jpg" }), clear: new Set(), existingPhotoPaths: existing, photoPathFor: (name) => `content/media/client/${name}` });
  const props = heroProps(other.content);
  assert.equal(props.background, "content/media/client/other.jpg");
  assert.ok(!("backgroundSource" in props), "the old source belongs to the old photo");
  assert.equal(props.backgroundBlur, "soft", "the strength stays: the new photo is blurred the same way");
});

test("the writer's smart step runs on the whole content", () => {
  const { content } = siteFromFull();
  const stripped = fillContent(content as unknown as Doc, makeDocument({ "doctor.name": "Δρ. Άννα Παπά", "doctor.specialty": "Dermatology" }), { mode: "update", photoPath: () => null });
  assert.equal((stripped.pages as Doc[]).some((page) => page.slug === "gallery"), false);
});

// ---------------------------------------------------------------------------------------------------------
// The core rule of an update (D14): the content after it equals the content before it, except at the paths the written keys map to.

/** Every leaf path (`a.b.0.c`) at which `after` differs from `before`; an array or object that appears or goes is one path. */
function changedPaths(before: unknown, after: unknown, path = ""): string[] {
  if (JSON.stringify(before) === JSON.stringify(after)) return [];
  const bothArrays = Array.isArray(before) && Array.isArray(after);
  const bothRecords = isRecord(before) && isRecord(after);
  if (bothArrays) {
    const length = Math.max(before.length, after.length);
    return Array.from({ length }, (_unused, index) => (index < before.length && index < after.length ? changedPaths(before[index], after[index], `${path}.${index}`) : [`${path}.${index}`])).flat();
  }
  if (bothRecords) {
    const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
    return [...keys].flatMap((key) => (key in before && key in after ? changedPaths(before[key], after[key], path ? `${path}.${key}` : key) : [path ? `${path}.${key}` : key]));
  }
  return [path];
}

/** `path` is one of the allowed paths, inside one, or the parent of one (a whole object that was `null` before). */
function isAllowed(path: string, allowed: readonly string[]): boolean {
  return allowed.some((entry) => path === entry || path.startsWith(`${entry}.`) || entry.startsWith(`${path}.`));
}

const DEIGMATIAS_FIXTURE = join(process.cwd(), "src", "lib", "test-fixtures", "dr-deigmatias", "content.json");

const SITES: readonly { name: string; load: () => Content }[] = [
  // Read only: the fixture is parsed into memory, never written.
  { name: "the dr-deigmatias fixture", load: () => parseContent(JSON.parse(readFileSync(DEIGMATIAS_FIXTURE, "utf8"))) },
  { name: "the example seed", load: () => structuredClone(exampleSeed("doctor", engineRoot()).content) },
];

interface SingleChange {
  readonly name: string;
  readonly key: string;
  /** The new text, or `null` when the site holds nothing to change at this key. */
  readonly next: (current: QuickstartDocument) => string | null;
  /** The content paths the key maps to. */
  readonly paths: (content: Doc) => string[];
}

const textOf = (value: string | { el: string; en: string } | undefined): string => (typeof value === "string" ? value : (value?.el ?? ""));

/** The content path of the first photo-gallery's photo list (`pages.2.sections.1.props.photos`); `pages` when the site has none. */
function galleryRoot(content: Doc): string {
  const pages = pagesOf(content);
  const pageIndex = pages.findIndex((page) => sectionsOf(page).some((section) => section.type === "photo-gallery"));
  if (pageIndex < 0) return "pages";
  const sectionIndex = list(pages[pageIndex].sections).findIndex((section) => rec(section).type === "photo-gallery");
  return `pages.${pageIndex}.sections.${sectionIndex}.props.photos`;
}

const SINGLE_CHANGES: readonly SingleChange[] = [
  { name: "phone", key: "contact.phone", next: () => "2310 000 111", paths: () => ["contact.phone"] },
  { name: "VAT number", key: "legal.vatNumber", next: () => "987654321", paths: () => ["identity.legal"] },
  { name: "registration number", key: "doctor.registrationNo", next: () => "ΙΣΘ 7777", paths: () => ["practice.registrationNo"] },
  { name: "doctor name", key: "doctor.name", next: (current) => `${textOf(current.values.get("doctor.name"))} Δοκιμή`, paths: () => ["practice.doctorName"] },
  { name: "street", key: "contact.street", next: () => "Οδός Δοκιμής 99", paths: () => ["contact.address.street"] },
  {
    name: "one service title",
    key: "services.1.name",
    next: (current) => (current.values.has("services.1.name") ? "Άλλος τίτλος υπηρεσίας" : null),
    paths: () => ["practice.services.0.name"],
  },
  {
    name: "one hours day",
    key: "hours.monday",
    next: () => "07:00-08:00",
    paths: (content) => {
      const index = list(rec(content.contact).hours).findIndex((entry) => rec(entry).day === "monday");
      return [index >= 0 ? `contact.hours.${index}` : "contact.hours"];
    },
  },
  {
    name: "specialty",
    key: "doctor.specialty",
    next: (current) => (current.values.get("doctor.specialty") === "Renal" ? "Oncologic" : "Renal"),
    paths: () => ["practice.specialty", "practice.medicalSpecialty"],
  },
  {
    // The home «Ασφάλιση» section and the like must stay: only the list a key belongs to is looked at (N1).
    name: "one CV entry",
    key: "about.education.1.title",
    next: (current) => (current.values.has("about.education.1.title") ? "Νέος τίτλος σπουδών" : null),
    paths: () => ["practice.cv.education.0.title"],
  },
  {
    name: "one expertise entry",
    key: "about.expertise.1",
    next: (current) => (current.values.has("about.expertise.1") ? "Νέα εξειδίκευση" : null),
    paths: () => ["practice.expertise.0"],
  },
  {
    name: "one gallery caption",
    key: "gallery.1.caption",
    next: (current) => (current.values.has("gallery.1.photo") ? "Νέα λεζάντα φωτογραφίας" : null),
    paths: (content) => [`${galleryRoot(content)}.0.caption`],
  },
];

/** A file as an Owner makes it: the exported document with one key edited (every other key as exported), or only that key. */
function fileWith(current: QuickstartDocument, key: string, text: string, whole: boolean): QuickstartDocument {
  if (!whole) return makeDocument({ [key]: text }, {}, ["el"]);
  const values = new Map(current.values);
  const old = current.values.get(key);
  values.set(key, typeof old === "object" && old !== null ? { el: text, en: old.en } : text);
  return { header: current.header, values };
}

for (const site of SITES) {
  for (const change of SINGLE_CHANGES) {
    for (const whole of [true, false]) {
      test(`update of ${site.name}: changing only the ${change.name} (${whole ? "the whole exported file" : "that key alone"}) changes only its own place`, () => {
        const content = site.load();
        const namer = photoNamer();
        const extras: SiteExtras = { labels: "el", folder: "dr-test", listName: "x", photoName: namer.name };
        const current = siteToDocument(content, extras);
        const text = change.next(current);
        if (text === null) return; // this site has no such item to change
        const plan = planUpdate({ content, current, file: fileWith(current, change.key, text, whole), clear: new Set(), existingPhotoPaths: namer.paths, photoPathFor: () => null });
        assert.equal(plan.empty, false, "the change is seen");
        assert.deepEqual(plan.diff.removedPlaces, [], "no page or section goes");
        assert.deepEqual(plan.diff.addedPlaces, [], "no page or section comes");
        const allowed = change.paths(content as unknown as Doc);
        const stray = changedPaths(content, plan.content).filter((path) => !isAllowed(path, allowed));
        assert.deepEqual(stray, [], `only ${allowed.join(", ")} may change`);
      });
    }
  }
}

test("a media file the example holds in a format the file cannot carry keeps its name, so an update never drops it", () => {
  const content = SITES[1].load();
  const namer = photoNamer();
  assert.equal(namer.name("content/media/logo.svg"), "logo.svg");
  assert.equal(namer.paths.get("logo.svg"), "content/media/logo.svg");
  const current = siteToDocument(content, { labels: "el", folder: "dr-test", listName: "x", photoName: namer.name });
  assert.equal(current.values.get("practice.logo"), "logo.svg");
});

/** The plan of changing `key` to `text` (a file naming that key alone) on `content`, with the site's own photo names. */
function planOf(content: Content, key: string, text: string) {
  const namer = photoNamer();
  const extras: SiteExtras = { labels: "el", folder: "dr-test", listName: "x", photoName: namer.name };
  const current = siteToDocument(content, extras);
  return planUpdate({ content, current, file: makeDocument({ [key]: text }, {}, ["el"]), clear: new Set(), existingPhotoPaths: namer.paths, photoPathFor: () => null });
}

function withEdit(content: Content, edit: (doc: Doc) => void): Content {
  const doc = structuredClone(content) as unknown as Doc;
  edit(doc);
  return parseContent(doc);
}

test("a phone-only update keeps a site's empty hours empty and its Sunday-first list in order", () => {
  const base = SITES[1].load();
  const empty = withEdit(base, (doc) => (rec(doc.contact).hours = []));
  assert.deepEqual(planOf(empty, "contact.phone", "2310 000 111").content.contact.hours, []);
  const sundayFirst = withEdit(base, (doc) => {
    const hours = list(rec(doc.contact).hours) as Doc[];
    rec(doc.contact).hours = [...hours.filter((entry) => entry.day === "sunday"), ...hours.filter((entry) => entry.day !== "sunday")];
  });
  assert.equal(planOf(sundayFirst, "contact.phone", "2310 000 111").content.contact.hours[0].day, "sunday");
  const changed = planOf(sundayFirst, "hours.tuesday", "10:00-11:00").content.contact.hours;
  assert.deepEqual(changed.map((entry) => entry.day), sundayFirst.contact.hours.map((entry) => entry.day), "the order is the site's");
  assert.deepEqual(changed.find((entry) => entry.day === "tuesday")?.ranges, [{ open: "10:00", close: "11:00" }]);
});

test("an update leaves the address line and a Greek-only period's English text alone, and a changed street keeps the line", () => {
  const base = SITES[1].load();
  const edited = withEdit(base, (doc) => {
    rec(rec(doc.contact).address).full = "Η πλήρης διεύθυνση";
    const education = list(rec(rec(doc.practice).cv).education) as Doc[];
    education[0] = { ...education[0], period: { el: "2023–σήμερα", en: "2023–present" } };
  });
  const street = planOf(edited, "contact.street", "Άλλη οδός 5").content;
  assert.equal(street.contact.address.full, "Η πλήρης διεύθυνση");
  const title = planOf(edited, "about.education.1.title", "Νέος τίτλος").content;
  assert.deepEqual(title.practice.cv.education[0].period, { el: "2023–σήμερα", en: "2023–present" });
  const kept = fillContent(edited as unknown as Doc, siteToDocument(edited, { labels: "el", folder: "x", listName: "x", photoName: photoNamer().name }), { mode: "update", photoPath: () => null });
  assert.deepEqual(rec(list(rec(rec(kept.practice).cv).education)[0]).period, { el: "2023–σήμερα", en: "2023–present" }, "the Greek text is unchanged, so the English one stays");
});

test("a doctor update writes the bio only into the section it was exported from, and no portrait into a hero without one", () => {
  const base = SITES[1].load();
  const edited = withEdit(base, (doc) => {
    const second = (list(doc.pages) as Doc[]).find((page) => page.slug === "contact") as Doc;
    second.sections = [{ type: "about-doctor", props: { body: { el: "Άλλο κείμενο", en: "Another text" }, portrait: null } }, ...list(second.sections)];
  });
  const plan = planOf(edited, "doctor.bio", "Νέο βιογραφικό");
  const bodies = (content: Content) => (content.pages as unknown as Doc[]).flatMap((page) => list(page.sections).filter(isRecord).filter((section) => section.type === "about-doctor").map((section) => JSON.stringify(rec(section.props).body)));
  const before = bodies(edited);
  const after = bodies(plan.content);
  assert.equal(before.length >= 2, true);
  assert.notEqual(after[0], before[0], "the exported section changes");
  assert.deepEqual(after.slice(1), before.slice(1), "no other section is overwritten");
});

test("a phone-only update does not remove a page that holds sections of another kind", () => {
  const doc = { pages: [{ slug: "about", sections: [{ type: "about-doctor", props: {} }, { type: "faq", props: {} }] }, { slug: "gallery", sections: [{ type: "photo-gallery", props: {} }, { type: "text-block", props: {} }] }] } as unknown as Doc;
  const file = makeDocument({ "contact.phone": "2310 000 111" });
  const updated = applySmartInclusion(doc, file, { mode: "update", groups: new Set(["about", "gallery"]), written: new Set(["contact.phone"]) });
  assert.deepEqual((updated.pages as Doc[]).map((page) => page.slug), ["about", "gallery"], "both pages hold another section, so they stay");
  const created = applySmartInclusion(doc, file, { mode: "create" });
  assert.deepEqual((created.pages as Doc[]).map((page) => page.slug), [], "a create removes them as before");
  const untouched = applySmartInclusion(doc, file, { mode: "update", groups: new Set(["contact"]), written: new Set(["contact.phone"]) });
  assert.deepEqual(untouched.pages, doc.pages, "a group the file did not change is not looked at");
});

// ---------------------------------------------------------------------------------------------------------
// Ticking «Διαγραφή» on every field of a repeat item (N2)

/** The keys the site holds at `prefix` or below it, a file that empties them all, and the ticks for all of them. */
function clearAll(current: QuickstartDocument, prefix: string) {
  const keys = [...current.values.keys()].filter((key) => key === prefix || key.startsWith(`${prefix}.`));
  return { keys, file: makeDocument(Object.fromEntries(keys.map((key) => [key, ""]))), clear: new Set(keys) };
}

interface ItemList {
  readonly name: string;
  readonly prefix: (number: number) => string;
  readonly items: (content: Doc) => unknown[];
  readonly root: (content: Doc) => string;
}

const ITEM_LISTS: readonly ItemList[] = [
  { name: "services", prefix: (n) => `services.${n}`, items: (c) => list(rec(c.practice).services), root: () => "practice.services" },
  {
    name: "gallery",
    prefix: (n) => `gallery.${n}`,
    items: (c) => {
      const section = sectionsOfType(c, "photo-gallery")[0]?.section;
      return section ? list(propsOf(section).photos) : [];
    },
    root: galleryRoot,
  },
  { name: "CV education", prefix: (n) => `about.education.${n}`, items: (c) => list(rec(rec(c.practice).cv).education), root: () => "practice.cv.education" },
  { name: "credentials", prefix: (n) => `about.credentials.${n}`, items: (c) => list(rec(c.practice).credentials), root: () => "practice.credentials" },
  { name: "expertise", prefix: (n) => `about.expertise.${n}`, items: (c) => list(rec(c.practice).expertise), root: () => "practice.expertise" },
  { name: "insurance", prefix: (n) => `about.insurance.${n}`, items: (c) => list(rec(c.practice).insurance), root: () => "practice.insurance" },
];

for (const site of SITES) {
  for (const kind of ITEM_LISTS) {
    for (const number of [1, 3]) {
      test(`update of ${site.name}: ticking «Διαγραφή» on every field of ${kind.name} item ${number} drops that item and nothing else`, () => {
        const content = site.load();
        const before = kind.items(content as unknown as Doc);
        if (before.length < 2 || before.length < number) return; // the site has no such item, or it is the only one
        const namer = photoNamer();
        const current = siteToDocument(content, { labels: "el", folder: "dr-test", listName: "x", photoName: namer.name });
        const { keys, file, clear } = clearAll(current, kind.prefix(number));
        assert.ok(keys.length > 0, "the site holds the item");
        const plan = planUpdate({ content, current, file, clear, existingPhotoPaths: namer.paths, photoPathFor: () => null });
        assert.equal(plan.empty, false, "the item goes, so the plan is not empty");
        const after = kind.items(plan.content as unknown as Doc);
        assert.equal(after.length, before.length - 1, "the list is one shorter");
        assert.equal(JSON.stringify(after), JSON.stringify(before.filter((_item, index) => index !== number - 1)), "every other item is as it was");
        for (const key of keys) assert.ok(plan.diff.emptied.some((field) => field.key === key), `the diff lists ${key}`);
        assert.deepEqual(plan.diff.removedPlaces, [], "no page or section goes");
        const stray = changedPaths(content, plan.content).filter((path) => !isAllowed(path, [kind.root(content as unknown as Doc)]));
        assert.deepEqual(stray, [], "nothing outside the list changes");
      });
    }
  }
}

test("a ticked, emptied service name alone is ignored and said: the service keeps its name", () => {
  const content = SITES[1].load();
  const namer = photoNamer();
  const current = siteToDocument(content, { labels: "el", folder: "dr-test", listName: "x", photoName: namer.name });
  const name = content.practice.services[0].name;
  const plan = planUpdate({ content, current, file: makeDocument({ "services.1.name": "" }), clear: new Set(["services.1.name"]), existingPhotoPaths: namer.paths, photoPathFor: () => null });
  assert.deepEqual(plan.content.practice.services[0].name, name);
  assert.equal(plan.empty, true, "nothing else was asked, so nothing changes");
  assert.ok(plan.diff.ignored.some((entry) => entry.key === "services.1.name"), "the diff says why the name stays");
});

test("a ticked, emptied slug is never regenerated: the service keeps its page address", () => {
  const content = SITES[1].load();
  const namer = photoNamer();
  const current = siteToDocument(content, { labels: "el", folder: "dr-test", listName: "x", photoName: namer.name });
  const slug = content.practice.services[0].slug;
  const plan = planUpdate({ content, current, file: makeDocument({ "services.1.slug": "" }), clear: new Set(["services.1.slug"]), existingPhotoPaths: namer.paths, photoPathFor: () => null });
  assert.equal(plan.content.practice.services[0].slug, slug);
  assert.equal(plan.empty, true, "the slug is all there is to the change, and it stays");
});

test("a clear-only plan that changes nothing is an empty plan", () => {
  const base = SITES[1].load();
  const edited = withEdit(base, (doc) => {
    const privacy = (list(doc.pages) as Doc[]).find((page) => page.slug === "privacy");
    const legal = privacy ? sectionsOf(privacy).find((section) => section.type === "legal") : undefined;
    assert.ok(legal, "the example has a privacy page with a legal section");
    propsOf(legal).sections = [{ h: { el: "", en: "" }, p: { el: "Το κείμενο.", en: "The text." } }];
  });
  const namer = photoNamer();
  const current = siteToDocument(edited, { labels: "el", folder: "dr-test", listName: "x", photoName: namer.name });
  assert.ok(current.values.has("legal.privacyText"), "the text is exported");
  const plan = planUpdate({ content: edited, current, file: makeDocument({ "legal.privacyText": "" }), clear: new Set(["legal.privacyText"]), existingPhotoPaths: namer.paths, photoPathFor: () => null });
  assert.equal(plan.empty, true);
  assert.equal(plan.content, edited);
});

// ---------------------------------------------------------------------------------------------------------
// A photo the export names without bytes (N3)

test("a name the export gives without bytes (an SVG logo) is not listed as emptied, and a tick on it writes nothing", () => {
  const content = SITES[1].load();
  const namer = photoNamer();
  const current = siteToDocument(content, { labels: "el", folder: "dr-test", listName: "x", photoName: namer.name });
  assert.equal(current.values.get("practice.logo"), "logo.svg");
  // What the reader makes of a name whose file did not arrive (`photo_missing`): the field is empty.
  const values = new Map(current.values);
  values.set("practice.logo", "");
  const file: QuickstartDocument = { header: current.header, values };
  const input = { content, current, file, existingPhotoPaths: namer.paths, photoPathFor: () => null };
  const listed = planUpdate({ ...input, clear: new Set() });
  assert.ok(listed.diff.emptied.some((field) => field.key === "practice.logo"), "without the set the logo is listed (the old behaviour)");
  const skipped = planUpdate({ ...input, clear: new Set(["practice.logo"]), unexportablePhotoNames: new Set(["logo.svg"]) });
  assert.deepEqual(skipped.diff.emptied, []);
  assert.equal(skipped.empty, true);
  assert.equal(skipped.content.identity.logo, content.identity.logo, "even a ticked emptying leaves it");
});

test("key helpers", () => {
  assert.equal(templateKey("services.2.faq.1.question"), "services.*.faq.*.question");
  assert.equal(groupOfKey("about.education.1.title"), "about");
});

test("RS-UX-FIX-06: the file's «Email παραλαβής μηνυμάτων» fills the site's «Παραλήπτης φόρμας», and an unchanged site is still an empty plan", () => {
  const { content, extras } = siteFromFull();
  assert.equal(content.integrations.formDelivery.recipient, "forms@dermatologia-test.gr", "the import fills the site field");
  const document = siteToDocument(content, extras);
  assert.equal(document.values.get("forms.email"), "forms@dermatologia-test.gr");
  const plan = planUpdate({ content, current: document, file: document, clear: new Set(), existingPhotoPaths: new Map(), photoPathFor: () => null });
  assert.equal(plan.empty, true);
});

test("RS-UX-FIX-06: an address only the kept client file holds (quickstart.formsEmail) is not the site's: re-uploading an old file shows it as a visible change; a changed or ticked-empty file moves the field", () => {
  const { content, extras } = siteFromFull();
  const doc = structuredClone(content) as unknown as Doc;
  delete rec(rec(doc.integrations).formDelivery).recipient;
  const empty = parseContent(doc);
  assert.equal("recipient" in empty.integrations.formDelivery, false);
  const legacy = { ...extras, formsEmail: "old@kept-file.gr" };
  assert.equal(siteToDocument(empty, legacy).values.has("forms.email"), false, "the kept address is not shown as the site's own");

  const current = siteToDocument(empty, legacy);
  // An old file naming the kept address: a visible change, written on apply (nothing is filled silently).
  const old = planUpdate({ content: empty, current, file: makeDocument({ "forms.email": "old@kept-file.gr" }), clear: new Set(), existingPhotoPaths: new Map(), photoPathFor: () => null });
  assert.deepEqual(old.diff.added.map((field) => field.key), ["forms.email"], "shown in the preview");
  assert.deepEqual(old.writtenKeys, ["forms.email"]);
  assert.equal(old.content.integrations.formDelivery.recipient, "old@kept-file.gr");
  // An update of anything else leaves the empty site field empty: no hidden fill.
  const phone = planUpdate({ content: empty, current, file: makeDocument({ "contact.phone": "2310 000 222" }), clear: new Set(), existingPhotoPaths: new Map(), photoPathFor: () => null });
  assert.deepEqual(phone.writtenKeys, ["contact.phone"]);
  assert.equal("recipient" in phone.content.integrations.formDelivery, false);

  const typed = siteToDocument(content, extras);
  const changed = planUpdate({ content, current: typed, file: makeDocument({ "forms.email": "new@forms.gr" }), clear: new Set(), existingPhotoPaths: new Map(), photoPathFor: () => null });
  assert.equal(changed.content.integrations.formDelivery.recipient, "new@forms.gr");
  const cleared = planUpdate({ content, current: typed, file: makeDocument({ "forms.email": "" }), clear: new Set(["forms.email"]), existingPhotoPaths: new Map(), photoPathFor: () => null });
  assert.equal("recipient" in cleared.content.integrations.formDelivery, false, "ticked empty removes the key");
});
