import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { findDroppedKeys } from "./dropped-keys";
import { FIELD_SPECS } from "./field-specs";
import { SITE_FIELD_SPECS } from "./field-specs/site";
import { buildHeaderNav } from "./nav";
import {
  activePageOf,
  addPage,
  canDeletePage,
  pageLockReason,
  canDuplicatePage,
  canRenamePage,
  chosenPages,
  deletePage,
  duplicatePage,
  movePageInMenu,
  nextNavOrder,
  pageMenuMoves,
  pageTitleProblem,
  renamePage,
  setPageEnabled,
  validateNewPageSlug,
} from "./page-ops";
import { dynamicRouteSlugs, resolvedPages, routablePages } from "./page-rules";
import { parseContent, type Content } from "./schema";
import { sectionKey } from "./section-keys";
import { SECTION_TYPE_SET } from "./section-types";
import { greeklishSlug } from "./slug";

/** The doctor example (read from `content/examples/`, whichever document `content/content.json` is). */
function doctor(): Content {
  return parseContent(JSON.parse(readFileSync(resolve("content/examples/doctor.content.json"), "utf8")));
}

/** The document still parses, loses no key on the way, and serialises the way a save would send it. */
function assertSavable(content: Content): Content {
  const raw = JSON.parse(JSON.stringify(content));
  const parsed = parseContent(raw);
  assert.deepEqual(findDroppedKeys(raw, parsed), []);
  return parsed;
}

const slugOf = (content: Content) => content.pages.map((page) => page.slug);

test("validateNewPageSlug: shape, taken, system routes, and the page limit, in Greek sentences", () => {
  const content = doctor();
  assert.equal(validateNewPageSlug(content, "syxnes-erotiseis"), null);
  assert.equal(validateNewPageSlug(content, "cookies"), "Υπάρχει ήδη σελίδα με αυτή τη διεύθυνση.", "the example has a cookies page since plan 41");
  assert.equal(validateNewPageSlug(content, "about"), "Υπάρχει ήδη σελίδα με αυτή τη διεύθυνση.");
  assert.equal(validateNewPageSlug(content, "home"), "Υπάρχει ήδη σελίδα με αυτή τη διεύθυνση.");
  assert.equal(validateNewPageSlug(content, "blog"), "Η διεύθυνση /el/blog ανήκει σε σελίδα του συστήματος· διαλέξτε άλλη.");
  // Any address no page and no system page holds is free: a page there is built from its sections.
  for (const slug of ["team", "prices", "faq", "reviews", "insurance"]) assert.equal(validateNewPageSlug(content, slug), null, slug);
  const shape = "Χρησιμοποιήστε μικρά λατινικά γράμματα, αριθμούς και παύλες, με γράμμα στην αρχή.";
  for (const bad of ["", "Syxnes", "1st", "syxnes--erotiseis", "-a", "a-", "συχνές", "a_b", "a/b"]) {
    assert.equal(validateNewPageSlug(content, bad), shape, JSON.stringify(bad));
  }
  assert.equal(validateNewPageSlug(content, "a".repeat(64)), "Χρησιμοποιήστε έως 63 χαρακτήρες.");
  // AUD-15-v-001 / f-002: a Windows device name and a path-like address are refused too.
  const windows = "Αυτό το όνομα δεν επιτρέπεται στα Windows· διαλέξτε άλλο.";
  for (const device of ["aux", "con", "nul", "prn", "com1", "lpt9"]) assert.equal(validateNewPageSlug(content, device), windows, device);
  for (const path of ["..", "../x", "a\\b", "C:/x"]) assert.equal(validateNewPageSlug(content, path), shape, path);
  const full = { ...content, pages: Array.from({ length: 100 }, (_, i) => ({ ...content.pages[0], slug: `p${i}` })) };
  assert.equal(validateNewPageSlug(full, "new-page"), "Ο ιστότοπος έχει ήδη 100 σελίδες, όσες επιτρέπονται το πολύ.");
});

test("pageTitleProblem wants a non-blank title", () => {
  assert.equal(pageTitleProblem("Συχνές ερωτήσεις"), null);
  assert.equal(pageTitleProblem("   "), "Γράψτε τον τίτλο της σελίδας.");
});

test("nextNavOrder: the top level of the header shares one line with the menu groups; groups and the legal row have their own", () => {
  const content = doctor();
  // Top level: home 0, groups «about» 1 and «services» 2, contact 3.
  assert.equal(nextNavOrder(content, "header"), 4);
  // Group «about»: the doctor 1, the practice 2.
  assert.equal(nextNavOrder(content, "header", "about"), 3);
  assert.equal(nextNavOrder(content, "header", "nothing-here"), 1);
  const legal = content.pages.filter((page) => page.nav?.area === "legal").map((page) => page.nav!.order);
  assert.equal(nextNavOrder(content, "legal"), Math.max(...legal) + 1);
});

test("addPage appends an enabled, section-built page with its title as heading and menu label", () => {
  const content = doctor();
  const title = "Συχνές ερωτήσεις";
  const slug = greeklishSlug(title);
  assert.equal(slug, "syxnes-erotiseis");
  const next = addPage(content, { slug, title: `  ${title} ` });
  assert.notEqual(next, content);
  assert.deepEqual(slugOf(next), [...slugOf(content), slug]);
  const page = next.pages.at(-1)!;
  assert.equal(page.enabled, true);
  assert.equal(page.seo, null);
  assert.deepEqual(page.nav, { label: { el: title, en: "" }, order: 4, area: "header", group: null });
  // The section the insert picker adds (the prose spec's defaults), headed by the page's title.
  assert.deepEqual(page.sections, [
    { type: "prose", props: { ...FIELD_SPECS.prose.defaults, heading: { el: title, en: "" } } },
  ]);
  const props = (page.sections[0] as { props: Record<string, unknown> }).props;
  assert.notEqual(props.body, FIELD_SPECS.prose.defaults.body, "a copy, never the spec's own object");
  const parsed = assertSavable(next);
  assert.ok(dynamicRouteSlugs(resolvedPages(parsed), SECTION_TYPE_SET).includes(slug), "the site serves it");
  assert.equal(content.pages.length + 1, next.pages.length, "the input document is not mutated");
});

test("addPage of a legal address makes a legal page in the footer's legal row; any other address is unchanged (AUD-24-d-001)", () => {
  const content = doctor();
  const withoutTerms = { ...content, pages: content.pages.filter((page) => page.slug !== "terms") };
  const next = addPage(withoutTerms, { slug: "terms", title: "Όροι χρήσης" });
  const page = next.pages.at(-1)!;
  assert.equal(page.slug, "terms");
  assert.equal(page.nav?.area, "legal");
  assert.equal(page.nav?.order, nextNavOrder(withoutTerms, "legal"));
  assert.deepEqual(page.sections, [{ type: "legal", props: FIELD_SPECS.legal.defaults }]);
  assert.ok(routablePages(resolvedPages(assertSavable(next)), SECTION_TYPE_SET).some((routable) => routable.slug === "terms"), "the site serves it");
  assert.equal(addPage(content, { slug: "news", title: "Νέα" }).pages.at(-1)!.nav?.area, "header");
});

test("addPage refuses an invalid address or a blank title by returning the same document", () => {
  const content = doctor();
  assert.equal(addPage(content, { slug: "about", title: "Σχετικά" }), content);
  assert.equal(addPage(content, { slug: "blog", title: "Ιστολόγιο" }), content);
  assert.equal(addPage(content, { slug: "Bad", title: "Κακή" }), content);
  assert.equal(addPage(content, { slug: "ok-page", title: " " }), content);
});

test("duplicatePage copies after the original, in its menu group, without its search-engine texts", () => {
  const content = doctor();
  const about = content.pages.find((page) => page.slug === "about")!;
  const next = duplicatePage(content, "about", "o-iatros-2", "Ο Ιατρός (2)");
  const index = next.pages.findIndex((page) => page.slug === "o-iatros-2");
  assert.equal(index, content.pages.indexOf(about) + 1);
  const copy = next.pages[index];
  assert.equal(copy.seo, null);
  assert.deepEqual(copy.nav, { label: { el: "Ο Ιατρός (2)", en: "" }, order: 3, area: "header", group: "about" });
  assert.equal(copy.enabled, about.enabled);
  assert.deepEqual(copy.sections, about.sections);
  copy.sections.forEach((entry, i) => {
    assert.notEqual(entry, about.sections[i], "deep copies");
    assert.notEqual(sectionKey(entry), sectionKey(about.sections[i]), "with their own keys");
  });
  assertSavable(next);
});

test("duplicatePage of a legal page stays in the legal row; of the home page, at the header's top level", () => {
  const content = doctor();
  const legal = duplicatePage(content, "privacy", "privacy-2", "Απόρρητο 2");
  const copy = legal.pages.find((page) => page.slug === "privacy-2")!;
  assert.equal(copy.nav?.area, "legal");
  assert.equal(copy.nav?.group, null);
  assert.equal(copy.nav?.order, nextNavOrder(content, "legal"));
  assertSavable(legal);

  const home = duplicatePage(content, "home", "arxiki-2", "Αρχική 2");
  assert.deepEqual(home.pages.find((page) => page.slug === "arxiki-2")!.nav, {
    label: { el: "Αρχική 2", en: "" },
    order: 4,
    area: "header",
    group: null,
  });
  assertSavable(home);
});

test("duplicatePage refuses an unknown source, a taken or invalid address, a blank title", () => {
  const content = doctor();
  assert.equal(duplicatePage(content, "missing", "x-copy", "Αντίγραφο"), content);
  assert.equal(duplicatePage(content, "about", "contact", "Αντίγραφο"), content);
  assert.equal(duplicatePage(content, "about", "Bad", "Αντίγραφο"), content);
  assert.equal(duplicatePage(content, "about", "about-copy", ""), content);
});

test("duplicatePage refuses a page whose sections are all hidden or that has none: its copy would not be served", () => {
  const content = doctor();
  const about = content.pages.find((page) => page.slug === "about")!;
  const hidden = {
    ...content,
    pages: content.pages.map((page) =>
      page === about ? { ...page, sections: page.sections.map((entry) => ({ ...entry, hidden: true })) } : page,
    ),
  } as Content;
  assert.equal(canDuplicatePage(hidden, "about"), false);
  assert.equal(duplicatePage(hidden, "about", "o-iatros-2", "Ο Ιατρός (2)"), hidden);
  const empty = { ...content, pages: content.pages.map((page) => (page === about ? { ...page, sections: [] } : page)) };
  assert.equal(canDuplicatePage(empty, "about"), false);
  for (const page of content.pages) assert.equal(canDuplicatePage(content, page.slug), true, `doctor ${page.slug}`);
});

test("renamePage changes the Greek menu label only; a page outside the menu is never put into it", () => {
  const content = doctor();
  const renamed = renamePage(content, "contact", " Επικοινωνήστε μαζί μας ");
  const contact = renamed.pages.find((page) => page.slug === "contact")!;
  assert.deepEqual(contact.nav?.label, { el: "Επικοινωνήστε μαζί μας", en: "Contact" });
  assert.equal(contact.nav?.order, 3);
  assert.equal(renamePage(renamed, "contact", "Επικοινωνήστε μαζί μας"), renamed, "no change, same document");
  assert.equal(renamePage(content, "contact", "  "), content);
  assert.equal(renamePage(content, "missing", "Κάτι"), content);

  const withLoosePage = addPage(content, { slug: "loose", title: "Χαλαρή" });
  const loose = { ...withLoosePage, pages: withLoosePage.pages.map((page) => (page.slug === "loose" ? { ...page, nav: null } : page)) };
  const loosePage = loose.pages.find((page) => page.slug === "loose")!;
  assert.equal(canRenamePage(loosePage), false, "outside the menu: no name to change");
  assert.equal(canRenamePage(contact), true);
  assert.equal(renamePage(loose, "loose", "Με όνομα"), loose, "no new public menu link from a rename");
  assertSavable(renamed);
});

test("setPageEnabled switches a page; the home page stays on", () => {
  const content = doctor();
  assert.equal(canDeletePage("home"), false);
  assert.equal(canDeletePage("about"), true);
  for (const legal of ["privacy", "terms", "cookies"]) {
    assert.equal(canDeletePage(legal), false, legal);
    assert.ok(pageLockReason(legal), legal);
    assert.equal(setPageEnabled(content, legal, false), content, legal);
    assert.equal(deletePage(content, legal), content, legal);
  }
  assert.ok(pageLockReason("home"));
  assert.equal(pageLockReason("about"), null);
  const off = setPageEnabled(content, "about", false);
  assert.equal(off.pages.find((page) => page.slug === "about")!.enabled, false);
  assert.equal(setPageEnabled(off, "about", false), off);
  assert.equal(setPageEnabled(content, "home", false), content);
  assert.equal(setPageEnabled(content, "missing", false), content);
  assertSavable(off);
});

test("deletePage removes a page; never the home page", () => {
  const content = doctor();
  const next = deletePage(content, "gallery");
  assert.deepEqual(
    slugOf(next),
    slugOf(content).filter((slug) => slug !== "gallery"),
  );
  assert.equal(deletePage(content, "home"), content);
  assert.equal(deletePage(content, "missing"), content);
  assertSavable(next);
});

test("the active page is the latest chosen page the document still has — never none while it has pages", () => {
  const content = doctor();
  const active = (doc: Content, trail: readonly string[]) => activePageOf(doc.pages, trail)?.slug;
  assert.equal(active(content, []), "home", "nothing chosen yet: the first page");
  assert.equal(active(content, ["about"]), "about");

  // «Νέα σελίδα» makes the new page the active one; undoing it leaves the page chosen before it.
  const added = addPage(content, { slug: "nea", title: "Νέα" });
  const trail = chosenPages(["about"], "nea");
  assert.deepEqual(trail, ["nea", "about"]);
  assert.equal(active(added, trail), "nea");
  assert.equal(active(content, trail), "about", "after the undo: the page edited before, not none");
  assert.equal(active(added, trail), "nea", "and after a redo the new page again");

  // A delete that is undone and redone while the page is open again: the editor moves to the page chosen before.
  const afterDelete = chosenPages(chosenPages(["gallery"], "about"), "gallery");
  assert.equal(active(deletePage(content, "gallery"), afterDelete), "about");
  // No chosen page is left (a version from the history without them): the first page.
  assert.equal(active(content, ["ghost", "phantom"]), "home");
  assert.equal(activePageOf([], ["home"]), null, "a document without pages has no active page");
});

test("the trail of chosen pages holds each page once, newest first, and stays short", () => {
  assert.deepEqual(chosenPages([], "home"), ["home"]);
  assert.deepEqual(chosenPages(["about", "home"], "home"), ["home", "about"]);
  let trail: string[] = [];
  for (let i = 0; i < 30; i += 1) trail = chosenPages(trail, `p${i}`);
  assert.equal(trail.length, 8);
  assert.equal(trail[0], "p29");
});

test("addPage with kind «media» seeds the video, podcast, hidden audiobook and hidden social-links sections with starter copy", () => {
  const content = doctor();
  const next = addPage(content, { slug: greeklishSlug("Πολυμέσα"), title: "Πολυμέσα", kind: "media" });
  const page = next.pages.at(-1)!;
  assert.equal(page.slug, "polymesa");
  assert.deepEqual(page.nav, { label: { el: "Πολυμέσα", en: "" }, order: 4, area: "header", group: null });
  assert.deepEqual(
    page.sections.map((section) => ({ type: (section as { type: string }).type, hidden: section.hidden })),
    [
      { type: "video-list", hidden: undefined },
      { type: "episode-list", hidden: undefined },
      { type: "audiobook", hidden: true },
      { type: "social-links", hidden: true },
    ],
  );
  const [videos, episodes, audiobook, social] = page.sections as { props: Record<string, unknown> }[];
  const rowTitle = { el: "Γράψτε εδώ τον τίτλο", en: "Write the title here" };
  const rowText = { el: "Γράψτε εδώ μια σύντομη περιγραφή", en: "Write a short description here" };
  assert.deepEqual(videos.props.title, { el: "Βίντεο", en: "Videos" });
  assert.deepEqual(videos.props.videos, [
    { url: "", title: rowTitle, description: rowText, poster: null },
    { url: "", title: rowTitle, description: rowText, poster: null },
  ]);
  assert.equal(videos.props.channelHref, "");
  assert.deepEqual(episodes.props.title, { el: "Podcast", en: "Podcast" });
  assert.deepEqual(episodes.props.episodes, [
    { title: rowTitle, description: rowText, date: "", href: "" },
    { title: rowTitle, description: rowText, date: "", href: "" },
  ]);
  assert.deepEqual(audiobook.props.title, { el: "Ηχητικό βιβλίο", en: "Audiobook" });
  assert.equal(audiobook.props.cover, null);
  assert.equal(audiobook.props.playInPage, true);
  assert.equal(episodes.props.playInPage, true);
  assert.deepEqual(social.props.title, { el: "Ακολουθήστε μας", en: "Follow us" });
  assert.deepEqual(social.props.links, []);
  assert.notEqual((videos.props.videos as unknown[])[0], (videos.props.videos as unknown[])[1], "rows are separate objects");
});

test("addPage without a kind is the «text» page, as before", () => {
  const content = doctor();
  const text = addPage(content, { slug: "faq", title: "Συχνές ερωτήσεις" });
  assert.deepEqual(text, addPage(content, { slug: "faq", title: "Συχνές ερωτήσεις", kind: "text" }));
  assert.equal((text.pages.at(-1)!.sections[0] as { type: string }).type, "prose");
});

// --- UXF2-B4-A: the menu line follows the list of groups ---------------------------------------------------

/** Dr. Deigmatias's document: the repo's copy, and his own file too when it sits next to this repository. */
const DRK_FILES = ["src/lib/test-fixtures/dr-deigmatias/content.json", "../dr-deigmatias/content/content.json"].filter((file) => existsSync(resolve(file)));

const loadDocument = (file: string): Content => parseContent(JSON.parse(readFileSync(resolve(file), "utf8")));

/** What the header menu draws, in order: the key of a group, the slug of a page. */
function menuOrder(content: Content): string[] {
  const routable = new Set(routablePages(resolvedPages(content), SECTION_TYPE_SET).map((page) => page.slug));
  const items = buildHeaderNav(content.pages, content.site.header.groups, routable, "el", { includeHome: false });
  return items.map((item) => (item.type === "group" ? `group:${item.key}` : item.slug));
}

/** The top-level menu line as stored: orders of the header pages (not home) and of the groups. */
function storedOrders(content: Content): Record<string, number> {
  const orders: Record<string, number> = {};
  for (const page of content.pages) {
    if (page.nav?.area === "header" && !page.nav.group && page.slug !== "home") orders[page.slug] = page.nav.order;
  }
  for (const group of content.site.header.groups) orders[`group:${group.key}`] = group.order;
  return orders;
}

const headerSpec = SITE_FIELD_SPECS.header;
/** `content` after the header form wrote its groups as `groups` (the rest of the form as it read). */
function writeGroups(content: Content, groups: unknown[]): Content {
  return headerSpec.write(content, { ...headerSpec.read(headerSpec.select(content)), groups });
}

test("menu groups: a document written unchanged keeps its pages, groups and menu byte for byte (dr-deigmatias)", () => {
  assert.ok(DRK_FILES.length > 0);
  for (const file of DRK_FILES) {
    const content = loadDocument(file);
    const written = headerSpec.write(content, headerSpec.read(headerSpec.select(content)));
    assert.equal(written.pages, content.pages, file);
    assert.equal(JSON.stringify(written.site.header.groups), JSON.stringify(content.site.header.groups), file);
    assert.deepEqual(menuOrder(written), menuOrder(content), file);
  }
});

test("menu groups: a group ↑/↓ moves it in the menu line and renumbers the line 1, 2, 3 (A, page P, B → B, P, A)", () => {
  const content = loadDocument(DRK_FILES[0]);
  const [about, services] = content.site.header.groups;
  const arranged: Content = {
    ...content,
    site: { ...content.site, header: { ...content.site.header, groups: [{ ...about, order: 1 }, { ...services, order: 3 }] } },
    pages: content.pages.map((page) =>
      page.slug === "contact" && page.nav ? { ...page, nav: { ...page.nav, order: 2 } } : page),
  };
  // «Υπηρεσίες» has no child here, so the menu draws it as a link to its page.
  assert.deepEqual(menuOrder(arranged), ["group:about-doctor", "contact", "services"]);

  const moved = writeGroups(arranged, [arranged.site.header.groups[1], arranged.site.header.groups[0]]);
  assert.deepEqual(menuOrder(moved), ["services", "contact", "group:about-doctor"]);
  assert.deepEqual(storedOrders(moved), { "group:services": 1, contact: 2, "group:about-doctor": 3 });
  assert.equal(moved.pages.find((page) => page.slug === "home")?.nav?.order, 0, "home keeps its place");
  assert.deepEqual(moved.pages.find((page) => page.slug === "about")?.nav, arranged.pages.find((page) => page.slug === "about")?.nav, "a grouped page keeps its own order");
  assert.deepEqual(parseContent(JSON.parse(JSON.stringify(moved))), moved);
});

test("menu groups: removing a group renumbers nothing", () => {
  const content = loadDocument(DRK_FILES[0]);
  const removed = writeGroups(content, [content.site.header.groups[1]]);
  assert.equal(removed.site.header.groups[0].order, content.site.header.groups[1].order);
  assert.deepEqual(storedOrders(removed).contact, storedOrders(content).contact);
});

test("menu groups: a new group lands at the end of the menu once it has a title and a page (order 4 on the dr-deigmatias document)", () => {
  const content = loadDocument(DRK_FILES[0]);
  const fresh = { key: "", label: { el: "Νέα", en: "" }, order: 0, source: null };
  const added = writeGroups(content, [...content.site.header.groups, fresh]);
  assert.equal(added.site.header.groups.at(-1)?.order, 4);
  const withPage: Content = { ...added, pages: added.pages.map((page) => (page.slug === "contact" && page.nav ? { ...page, nav: { ...page.nav, group: "omada" } } : page)) };
  assert.equal(menuOrder(withPage).at(-1), "group:omada");
});

/** The menu with «Αρχική» listed, as the desktop draws it when `site.header.homeLink` is on. */
function menuWithHome(content: Content): string[] {
  const routable = new Set(routablePages(resolvedPages(content), SECTION_TYPE_SET).map((page) => page.slug));
  const items = buildHeaderNav(content.pages, content.site.header.groups, routable, "el", { includeHome: true });
  return items.map((item) => (item.type === "group" ? `group:${item.key}` : item.slug));
}

test("menu groups: two pages with the same number (dr-deigmatias: Πολυμέσα 3, Επικοινωνία 3) keep their order through a move", () => {
  const content = loadDocument(DRK_FILES[0]);
  // The gallery as a top-level page tied with «Επικοινωνία» at 3, before it in pages[] (so drawn before it).
  const tied: Content = {
    ...content,
    pages: content.pages.map((page) => (page.slug === "gallery" && page.nav ? { ...page, nav: { ...page.nav, group: null, order: 3 } } : page)),
  };
  assert.deepEqual(menuOrder(tied).slice(-2), ["gallery", "contact"]);
  const [about, services] = tied.site.header.groups;
  const moved = writeGroups(tied, [services, about]);
  assert.deepEqual(menuOrder(moved).slice(-2), ["gallery", "contact"]);
  assert.deepEqual(storedOrders(moved), { "group:services": 1, "group:about-doctor": 2, gallery: 3, contact: 4 });
});

test("menu groups: with «Αρχική» in the menu, a group move changes the place of nothing but the groups", () => {
  const content = loadDocument(DRK_FILES[0]);
  assert.equal(content.site.header.homeLink, true);
  // «Επικοινωνία» numbered 0 and first in pages[]: the menu draws it before «Αρχική».
  const contact = content.pages.find((page) => page.slug === "contact")!;
  const first: Content = {
    ...content,
    pages: [{ ...contact, nav: { ...contact.nav!, order: 0 } }, ...content.pages.filter((page) => page.slug !== "contact")],
  };
  assert.deepEqual(menuWithHome(first), ["contact", "home", "group:about-doctor", "services"]);
  const [about, services] = first.site.header.groups;
  const moved = writeGroups(first, [services, about]);
  assert.deepEqual(menuWithHome(moved), ["contact", "home", "services", "group:about-doctor"]);

  // The usual case: «Αρχική» first at 0 keeps its 0; the rest is numbered from 1.
  const plainMove = writeGroups(content, [content.site.header.groups[1], content.site.header.groups[0]]);
  assert.equal(plainMove.pages.find((page) => page.slug === "home")?.nav?.order, 0);
  assert.deepEqual(storedOrders(plainMove), { "group:services": 1, "group:about-doctor": 2, contact: 3 });
});

// --- UXF2-B4-B: a page moves left/right in the menu, or up/down in its group ----------------------------------

/** The document with «Πολυμέσα» top-level and tied with «Επικοινωνία» at 3, as on the dr-deigmatias site. */
function tiedGallery(): Content {
  const content = loadDocument(DRK_FILES[0]);
  return {
    ...content,
    pages: content.pages.map((page) => (page.slug === "gallery" && page.nav ? { ...page, nav: { ...page.nav, group: null, order: 3 } } : page)),
  };
}

const orderOfPage = (content: Content, slug: string) => content.pages.find((page) => page.slug === slug)?.nav?.order;

test("movePageInMenu: «Επικοινωνία» left goes before «Πολυμέσα» in the drawn menu, through renumbering (tie at 3)", () => {
  const tied = tiedGallery();
  assert.deepEqual(menuOrder(tied).slice(-2), ["gallery", "contact"]);
  const moved = movePageInMenu(tied, "contact", "earlier");
  assert.deepEqual(menuOrder(moved).slice(-2), ["contact", "gallery"]);
  assert.deepEqual(storedOrders(moved), { "group:about-doctor": 1, "group:services": 2, contact: 3, gallery: 4 });
  assert.equal(orderOfPage(moved, "home"), 0, "«Αρχική» keeps its 0");
  assertSavable(moved);
});

test("movePageInMenu: right undoes left; a group is passed like a page", () => {
  const tied = tiedGallery();
  const once = movePageInMenu(tied, "contact", "earlier");
  assert.deepEqual(menuOrder(movePageInMenu(once, "contact", "later")), menuOrder(tied));
  const twice = movePageInMenu(once, "contact", "earlier");
  assert.deepEqual(menuOrder(twice).slice(-3), ["contact", "services", "gallery"], "«Υπηρεσίες» is a group that draws as its own page link");
});

test("movePageInMenu: a grouped page moves down inside its group, and the group is renumbered 1, 2", () => {
  const content = loadDocument(DRK_FILES[0]);
  const down = movePageInMenu(content, "about", "later");
  const inGroup = down.pages.filter((page) => page.nav?.group === "about-doctor").sort((a, b) => a.nav!.order - b.nav!.order);
  assert.deepEqual(inGroup.map((page) => page.slug), ["gallery", "about"]);
  assert.equal(orderOfPage(down, "gallery"), 1);
  assert.equal(orderOfPage(down, "about"), 2);
  assert.equal(orderOfPage(down, "contact"), orderOfPage(content, "contact"), "the top level is untouched");
  assert.deepEqual(down.site.header.groups, content.site.header.groups);
});

test("pageMenuMoves: the ends are disabled; «Αρχική», a page outside the menu and the legal row cannot move", () => {
  const tied = tiedGallery();
  assert.deepEqual(pageMenuMoves(tied, "gallery"), { area: "top", canEarlier: true, canLater: true });
  assert.deepEqual(pageMenuMoves(tied, "contact"), { area: "top", canEarlier: true, canLater: false });
  const content = loadDocument(DRK_FILES[0]);
  assert.deepEqual(pageMenuMoves(content, "about"), { area: "group", canEarlier: false, canLater: true });
  assert.equal(pageMenuMoves(content, "home"), null);
  assert.equal(pageMenuMoves(content, "services"), "outside", "no nav: not in the menu");
  assert.equal(pageMenuMoves(content, "privacy"), "outside", "the legal row is not the header menu");
  const refused = [["contact", "later"], ["about", "earlier"], ["home", "later"], ["services", "later"], ["privacy", "earlier"]] as const;
  for (const [slug, move] of refused) assert.equal(movePageInMenu(tied, slug, move), tied, `${slug} ${move}: the same document, no undo step`);
});

test("movePageInMenu: «Αρχική» stays first; a page cannot move before it", () => {
  const content = loadDocument(DRK_FILES[0]);
  assert.equal(content.site.header.homeLink, true);
  let moved = content;
  for (let press = 0; press < 2; press += 1) moved = movePageInMenu(moved, "contact", "earlier");
  assert.deepEqual(menuWithHome(moved), ["home", "contact", "group:about-doctor", "services"]);
  assert.equal(orderOfPage(moved, "home"), 0);
  assert.deepEqual(pageMenuMoves(moved, "contact"), { area: "top", canEarlier: false, canLater: true });
  assert.equal(movePageInMenu(moved, "contact", "earlier"), moved);
});

// UXF2-B4-B review: the move counts only what the menu draws (`buildHeaderNav`), so every press is one visible step.
test("movePageInMenu: a switched-off neighbour is passed over; an untitled group at the end leaves «δεξιά» greyed", () => {
  const tied = tiedGallery();
  const galleryOff: Content = { ...tied, pages: tied.pages.map((page) => (page.slug === "gallery" ? { ...page, enabled: false } : page)) };
  assert.deepEqual(menuOrder(galleryOff).slice(-2), ["services", "contact"]);
  const moved = movePageInMenu(galleryOff, "contact", "earlier");
  assert.deepEqual(menuOrder(moved).slice(-2), ["contact", "services"], "one press, one step on the screen");
  assertSavable(moved);

  const untitled = { key: "spare", label: { el: "", en: "" }, order: 9, source: null };
  const withSpare: Content = { ...tied, site: { ...tied.site, header: { ...tied.site.header, groups: [...tied.site.header.groups, untitled] } } };
  assert.equal(menuOrder(withSpare).at(-1), "contact");
  assert.deepEqual(pageMenuMoves(withSpare, "contact"), { area: "top", canEarlier: true, canLater: false });
  assert.equal(movePageInMenu(withSpare, "contact", "later"), withSpare);
});

test("pageMenuMoves: a page the menu does not draw (switched off) is outside the menu and cannot move", () => {
  const content = loadDocument(DRK_FILES[0]);
  const off: Content = { ...content, pages: content.pages.map((page) => (page.slug === "contact" ? { ...page, enabled: false } : page)) };
  assert.equal(pageMenuMoves(off, "contact"), "outside");
  assert.equal(movePageInMenu(off, "contact", "earlier"), off);
});

test("movePageInMenu on the dr-deigmatias content: «Επικοινωνία» left goes before «Πολυμέσα»; only «Πολυμέσα»'s number is written", () => {
  // The live document (read-only) when its checkout is beside this repo; the fixture has no «Πολυμέσα».
  for (const file of DRK_FILES.filter((candidate) => candidate.startsWith("../"))) {
    const content = loadDocument(file);
    assert.deepEqual(menuOrder(content).slice(-2), ["media", "contact"], file);
    const moved = movePageInMenu(content, "contact", "earlier");
    assert.deepEqual(menuOrder(moved).slice(-2), ["contact", "media"], file);
    const changed = moved.pages.filter((page, index) => page !== content.pages[index]).map((page) => [page.slug, page.nav?.order]);
    assert.deepEqual(changed, [["media", 4]], `${file}: «Επικοινωνία» keeps its 3`);
    moved.site.header.groups.forEach((group, index) => assert.equal(group, content.site.header.groups[index], file));
    assertSavable(moved);
  }
});
