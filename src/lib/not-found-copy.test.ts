import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  bothLanguages,
  localeNotFoundCopy,
  ROOT_NOT_FOUND_FALLBACK,
  ROOT_NOT_FOUND_ORDER_SCRIPT,
  rootNotFoundActions,
  rootNotFoundContactLinks,
  rootNotFoundCopy,
  rootNotFoundTabTitle,
  rootPageHref,
} from "@/lib/not-found-copy";
import { createReaders } from "@/lib/readers";
import { parseContent, type Site } from "@/lib/schema";
import doctorJson from "../../content/examples/doctor.content.json";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (...segments: string[]) => fs.readFileSync(path.join(repoRoot, ...segments), "utf8");
/** Source with its comments removed, so a comment that explains history is not mistaken for code. */
const withoutComments = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

/** The doctor example with its contact page on or off, read the way the site's navigation reads it. */
const readersFor = (contactEnabled: boolean) => {
  const raw = structuredClone(doctorJson) as unknown as { pages: { slug: string; enabled: boolean }[] };
  for (const page of raw.pages) if (page.slug === "contact") page.enabled = contactEnabled;
  return createReaders(parseContent(raw), { assertSample: false });
};
const routableByLocale = (readers: ReturnType<typeof readersFor>) => ({
  el: readers.getNav("el").routableSlugs,
  en: readers.getNav("en").routableSlugs,
});

const EMPTY: Site["notFound"] = { title: { el: "", en: "" }, body: { el: "", en: "" } };
const AUTHORED: Site["notFound"] = {
  title: { el: "Δεν βρέθηκε", en: "Not found" },
  body: { el: "Η σελίδα δεν υπάρχει ή μετακινήθηκε.", en: "The page does not exist or has moved." },
};
const MESSAGES = { title: "Τίτλος μηνύματος", body: "Σώμα μηνύματος" };

// --- the root 404 (out/404.html): both languages at once --------------------------

test("with no site.notFound the root 404 prints today's two lines and nothing else", () => {
  assert.deepEqual(rootNotFoundCopy(EMPTY), {
    titleEl: "Η σελίδα δεν βρέθηκε",
    titleEn: "Page not found.",
    bodyEl: "",
    bodyEn: "",
  });
  assert.deepEqual(ROOT_NOT_FOUND_FALLBACK, { titleEl: "Η σελίδα δεν βρέθηκε", titleEn: "Page not found." });
});

test("a document that never mentions `site` parses to the same fallback lines", () => {
  const raw: Record<string, unknown> = structuredClone(doctorJson);
  delete raw.site;
  // The example's menu groups live in `site`; with no `site` a page cannot sit in one.
  raw.pages = (raw.pages as { nav?: object | null }[]).map((page) => (page.nav ? { ...page, nav: { ...page.nav, group: null } } : page));
  const { site } = parseContent(raw);
  assert.deepEqual(site.notFound, EMPTY);
  assert.deepEqual(rootNotFoundCopy(site.notFound), rootNotFoundCopy(EMPTY));
});

test("an authored title and message replace the fallback, in both languages", () => {
  assert.deepEqual(rootNotFoundCopy(AUTHORED), {
    titleEl: "Δεν βρέθηκε",
    titleEn: "Not found",
    bodyEl: "Η σελίδα δεν υπάρχει ή μετακινήθηκε.",
    bodyEn: "The page does not exist or has moved.",
  });
});

test("each language falls back on its own: an untranslated English title shows the English fallback, never the Greek", () => {
  const copy = rootNotFoundCopy({ ...AUTHORED, title: { el: "Δεν βρέθηκε", en: "" } });
  assert.equal(copy.titleEl, "Δεν βρέθηκε");
  assert.equal(copy.titleEn, "Page not found.");
  const reverse = rootNotFoundCopy({ ...AUTHORED, title: { el: "", en: "Not found" } });
  assert.equal(reverse.titleEl, "Η σελίδα δεν βρέθηκε");
  assert.equal(reverse.titleEn, "Not found");
});

test("a blank message is not printed at all, and whitespace counts as blank", () => {
  const copy = rootNotFoundCopy({
    title: { el: "   ", en: "\n" },
    body: { el: "  ", en: "The page does not exist." },
  });
  assert.equal(copy.titleEl, ROOT_NOT_FOUND_FALLBACK.titleEl);
  assert.equal(copy.titleEn, ROOT_NOT_FOUND_FALLBACK.titleEn);
  assert.equal(copy.bodyEl, "");
  assert.equal(copy.bodyEn, "The page does not exist.");
});

test("the copy is trimmed", () => {
  assert.equal(rootNotFoundCopy({ ...EMPTY, title: { el: "  Δεν βρέθηκε ", en: " Not found  " } }).titleEn, "Not found");
});

test("the root 404 has a tab title naming both headlines, so the tab never shows the bare URL", () => {
  assert.equal(rootNotFoundTabTitle(rootNotFoundCopy(EMPTY)), "404 · Η σελίδα δεν βρέθηκε / Page not found.");
  assert.equal(rootNotFoundTabTitle(rootNotFoundCopy(AUTHORED)), "404 · Δεν βρέθηκε / Not found");
  const root = withoutComments(read("src", "app", "global-not-found.tsx"));
  assert.ok(root.includes("<title>{tabTitle}</title>"), "the root 404 renders no <title>");
});

// --- [locale]/not-found.tsx: one language, messages as the fallback ---------------

test("the localized 404 shows site.notFound for the visitor's locale", () => {
  assert.deepEqual(localeNotFoundCopy(AUTHORED, "el", MESSAGES), {
    title: "Δεν βρέθηκε",
    body: "Η σελίδα δεν υπάρχει ή μετακινήθηκε.",
  });
  assert.deepEqual(localeNotFoundCopy(AUTHORED, "en", MESSAGES), {
    title: "Not found",
    body: "The page does not exist or has moved.",
  });
});

test("an untranslated English field shows the Greek one, as all content does", () => {
  const notFound: Site["notFound"] = { title: { el: "Δεν βρέθηκε", en: "" }, body: { el: "Δεν υπάρχει.", en: "" } };
  assert.deepEqual(localeNotFoundCopy(notFound, "en", MESSAGES), { title: "Δεν βρέθηκε", body: "Δεν υπάρχει." });
});

test("with no site.notFound the localized 404 prints the messages file's strings, as it did before", () => {
  assert.deepEqual(localeNotFoundCopy(EMPTY, "el", MESSAGES), MESSAGES);
  assert.deepEqual(localeNotFoundCopy(EMPTY, "en", MESSAGES), MESSAGES);
  // Title and message fall back independently.
  const titleOnly: Site["notFound"] = { ...EMPTY, title: AUTHORED.title };
  assert.deepEqual(localeNotFoundCopy(titleOnly, "en", MESSAGES), { title: "Not found", body: MESSAGES.body });
});

test("whitespace is blank here too, and an empty fallback leaves the message empty (the page omits the paragraph)", () => {
  assert.deepEqual(localeNotFoundCopy({ ...EMPTY, body: { el: "  ", en: "" } }, "el", { title: "T", body: "" }), {
    title: "T",
    body: "",
  });
});

// --- the pages read them ----------------------------------------------------------

test("neither 404 page carries copy of its own: both take it from site.notFound", () => {
  const root = withoutComments(read("src", "app", "global-not-found.tsx"));
  assert.ok(root.includes("rootNotFoundCopy(builtReaders.getSite().notFound, englishHome)"), "the root 404 does not read site.notFound");
  assert.ok(!root.includes(ROOT_NOT_FOUND_FALLBACK.titleEl), "the root 404 hard-codes its Greek title");
  assert.ok(!root.includes("Page not found"), "the root 404 hard-codes its English line");

  const localized = withoutComments(read("src", "app", "[locale]", "not-found.tsx"));
  assert.ok(localized.includes("localeNotFoundCopy(builtReaders.getSite().notFound"), "[locale]/not-found.tsx does not read site.notFound");
  assert.ok(localized.includes('t("cta")'), "the button stays the neutral notFound.cta message");
});

test("the root 404 marks its English lines lang=en and links «Home» to the English home when English is on (SITE-005)", () => {
  const root = withoutComments(read("src", "app", "global-not-found.tsx"));
  // The block carries `lang="en"` for both of its lines (UXF-36 review Med2: <html lang> stays Greek).
  const englishBlock = root.slice(root.indexOf('<div id="nf-en" lang="en">'), root.indexOf("</div>", root.indexOf('<div id="nf-en"')));
  assert.ok(englishBlock.includes("{copy.titleEn}") && englishBlock.includes("{copy.bodyEn}"), "the English title and message sit in the block marked English");
  assert.ok(root.includes('href={`/${ENGLISH}`} lang="en"'), "«Home» goes to the English home");
  assert.ok(root.includes('<span lang="en">{label.en}</span>'), "the English half of a button is marked English");
});

test("the root 404's wordmark link has vertical padding and stays inline: a 44 px tap area that moves no line (AUD-10-d-003)", () => {
  const root = withoutComments(read("src", "app", "global-not-found.tsx"));
  const start = root.indexOf("href={`/${locale}`}");
  const wordmarkLink = root.slice(start, root.indexOf("</a>", start));
  assert.ok(start >= 0, "found the wordmark link");
  assert.ok(wordmarkLink.includes('padding: "0.5rem 0"'), "vertical padding grows the touch area");
  assert.ok(!/display\s*:/.test(wordmarkLink), "no display: the link stays inline");
});

// --- the booking button and the phone under the home link (plan 42) ---------------

const FALLBACK_LABELS = { bookEl: "Κάντε κράτηση", bookEn: "Book now", callEl: "Καλέστε μας", callEn: "Call us" };
const CALL = { href: "tel:+302101234567", external: false };

test("the root 404 offers the site's booking link and phone, with one label in both languages", () => {
  const book = { href: "/contact", external: false };
  const actions = rootNotFoundActions(
    { el: { call: CALL, book: { ...book, label: "Ραντεβού" } }, en: { call: CALL, book: { ...book, label: "Appointment" } } },
    "+30 210 1234567",
    FALLBACK_LABELS,
    "el",
  );
  assert.deepEqual(actions.book, { href: "/el/contact", external: false, label: { el: "Ραντεβού", en: "Appointment" } });
  assert.deepEqual(actions.call, { href: "tel:+302101234567", label: { el: "Καλέστε μας", en: "Call us" }, number: "+30 210 1234567" });
});

test("a DoctorAnytime fallback has no label of its own: the messages' neutral one; no phone, no booking: nothing", () => {
  const profile = { href: "https://www.doctoranytime.gr/d/x", external: true, label: null };
  const actions = rootNotFoundActions({ el: { call: null, book: profile }, en: { call: null, book: profile } }, "", FALLBACK_LABELS, "el");
  assert.deepEqual(actions.book, { href: profile.href, external: true, label: { el: "Κάντε κράτηση", en: "Book now" } });
  assert.equal(actions.call, null);
  const none = rootNotFoundActions({ el: { call: null, book: null }, en: { call: null, book: null } }, "", FALLBACK_LABELS, "el");
  assert.deepEqual(none, { book: null, call: null });
});

test("V3-5 re-review N1: a Greek-only site prints none of its stored English on the root 404; with English on, all of it", () => {
  const greekOnly = rootNotFoundCopy(AUTHORED, false);
  assert.equal(greekOnly.titleEl, AUTHORED.title.el.trim());
  assert.equal(greekOnly.titleEn, ROOT_NOT_FOUND_FALLBACK.titleEn);
  assert.equal(greekOnly.bodyEn, "");
  assert.deepEqual(rootNotFoundCopy(AUTHORED, true), rootNotFoundCopy(AUTHORED));
  assert.equal(rootNotFoundCopy(AUTHORED, true).titleEn, AUTHORED.title.en.trim());
  const book = { href: "/contact", external: false };
  const both = { el: { call: CALL, book: { ...book, label: "Ραντεβού" } }, en: { call: CALL, book: { ...book, label: "Write the label here" } } };
  assert.deepEqual(rootNotFoundActions(both, "", FALLBACK_LABELS, "el", false).book?.label, { el: "Ραντεβού", en: "Book now" });
  assert.deepEqual(rootNotFoundActions(both, "", FALLBACK_LABELS, "el", true).book?.label, { el: "Ραντεβού", en: "Write the label here" });
});

test("a page link gets the default language; one that names its language, another site or a tel: link stays", () => {
  assert.equal(rootPageHref("/contact", "el"), "/el/contact");
  assert.equal(rootPageHref("/", "el"), "/el");
  assert.equal(rootPageHref("/en/contact", "el"), "/en/contact");
  assert.equal(rootPageHref("https://cal.com/x", "el"), "https://cal.com/x");
  assert.equal(rootPageHref("//evil.example", "el"), "//evil.example");
  assert.deepEqual(bothLanguages("Ραντεβού", "Ραντεβού"), { el: "Ραντεβού", en: null }, "the same text twice is said once");
});

test("both 404 pages draw the booking button and the phone under the home link", () => {
  const root = withoutComments(read("src", "app", "global-not-found.tsx"));
  assert.ok(root.indexOf('"Αρχική"') < root.indexOf("label={book.label}"), "the root 404's booking button is under the home link");
  assert.ok(root.includes("rootNotFoundActions("), "the root 404 does not read the site's actions");
  const localized = withoutComments(read("src", "app", "[locale]", "not-found.tsx"));
  assert.ok(localized.includes("builtReaders.getSiteActions(locale)"), "the localized 404 does not read the site's actions");
  assert.ok(localized.indexOf('t("cta")') < localized.indexOf("<ActionLink"), "the localized booking button is under the home link");
});

// --- the root 404 under /en: English first (UXF-36, R-160) -------------------------

/** Runs the page's inline script against a stand-in document and reports everything it did to it. */
function runOrderScript(pathname: string) {
  const moved: string[] = [];
  const parent = { insertBefore: (node: { id: string }, before: { id: string }) => moved.push(`${node.id} before ${before.id}`) };
  const attributes: Record<string, string> = {};
  const root = { lang: "el", setAttribute: (name: string, value: string) => void (attributes[name] = value) };
  const elements: Record<string, unknown> = { "nf-el": { id: "nf-el", parentNode: parent }, "nf-en": { id: "nf-en", parentNode: parent } };
  const fakeDocument = { documentElement: root, getElementById: (id: string) => elements[id] };
  // The script is the page's own constant, run here against a stand-in `location` and `document`.
  new Function("location", "document", ROOT_NOT_FOUND_ORDER_SCRIPT)({ pathname }, fakeDocument);
  return { moved, attributes, lang: root.lang };
}

test("the root 404's inline script only sets a hook attribute under /en: no node moves, <html lang> untouched (UXF-36 review M1, Med2)", () => {
  // Moving a node before React hydrates is a hydration mismatch (React then renders Greek first again), and
  // `lang="en"` on <html> would read the Greek text in an English voice: the script changes one attribute only.
  assert.deepEqual(runOrderScript("/en/missing"), { moved: [], attributes: { "data-nf-first": "en" }, lang: "el" });
  assert.deepEqual(runOrderScript("/en"), { moved: [], attributes: { "data-nf-first": "en" }, lang: "el" });
  assert.deepEqual(runOrderScript("/el/missing"), { moved: [], attributes: {}, lang: "el" });
  assert.deepEqual(runOrderScript("/whatever"), { moved: [], attributes: {}, lang: "el" });
  assert.deepEqual(runOrderScript("/english-teacher"), { moved: [], attributes: {}, lang: "el" });
});

test("the root 404 puts the English block first with CSS alone: same markup for server and browser (UXF-36 review M1)", () => {
  const root = withoutComments(read("src", "app", "global-not-found.tsx"));
  assert.ok(root.includes('html[data-nf-first="en"] #nf-en{order:-1}'), "the order comes from CSS keyed on the script's attribute");
  assert.ok(!root.includes('html[lang="en"]'), "nothing keys on <html lang>");
  assert.ok(root.includes("suppressHydrationWarning"), "the script's attribute on <html> is no hydration mismatch");
  assert.ok(root.includes('id="nf-blocks"'), "the two blocks share one flex column, so `order` applies");
});

test("the root 404 offers the contact page only where the site serves it (UXF-36 review Med3)", () => {
  const withContact = readersFor(true);
  const withoutContact = readersFor(false);
  assert.deepEqual(rootNotFoundContactLinks(routableByLocale(withContact), true), { el: true, en: true });
  assert.deepEqual(rootNotFoundContactLinks(routableByLocale(withoutContact), true), { el: false, en: false }, "a disabled page is a 404 itself");
  assert.deepEqual(rootNotFoundContactLinks(routableByLocale(withContact), false), { el: true, en: false }, "a Greek-only site has no English link");
  const root = withoutComments(read("src", "app", "global-not-found.tsx"));
  assert.ok(root.includes("rootNotFoundContactLinks(") && root.includes("routableSlugs"), "the page asks the navigation's own routable pages");
  // The links depend on the helper's answer, per language (UXF-36 re-review L3).
  assert.ok(root.includes("{contactLinks.el ? (") && root.includes("{contactLinks.en ? ("), "the Contact links are not drawn from the helper's answer");
});

test("the root 404 links to the home and contact pages, follows the dark scheme and wraps each language in its block", () => {
  const root = withoutComments(read("src", "app", "global-not-found.tsx"));
  assert.ok(root.includes("/contact"), "no link to the contact page");
  assert.ok(root.includes("themeStyleSheet(theme.tokens)"), "the dark colours of the theme are not emitted");
  assert.ok(root.includes("var(--background"), "the page paints with the colour variables, not the light literals only");
  assert.ok(root.includes('id="nf-el"') && root.includes('id="nf-en"'), "the two language blocks the script swaps");
  assert.ok(root.includes("ROOT_NOT_FOUND_ORDER_SCRIPT"), "the page does not run the order script");
});

// The root 404 cannot be drawn in node (it imports next/font), so the page's source is read: the external booking link ends in the
// visually hidden notice in both languages, in inline styles (this page has no Tailwind and no next-intl). UXF-37 review L3.
test("the root 404's external booking link says it opens a new tab, in both languages, with an inline visually hidden span", () => {
  const root = withoutComments(read("src", "app", "global-not-found.tsx"));
  assert.ok(root.includes('const VISUALLY_HIDDEN = { position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" } as const;'));
  const book = root.slice(root.indexOf("<Bilingual label={book.label} />"));
  const notice = book.slice(0, book.indexOf(") : null}"));
  const flat = notice.split(/\s+/).join(" ");
  assert.ok(flat.includes("{book.external ? ( <span style={VISUALLY_HIDDEN}>"), "only an external link carries it");
  assert.ok(notice.includes('el: "(ανοίγει σε νέα καρτέλα)", en: "(opens in a new tab)"'), "Greek with its English");
});
