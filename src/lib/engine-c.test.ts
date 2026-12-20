import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { Children, createElement, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import doctorExample from "../../content/examples/doctor.content.json";
import { PostGrid } from "@/components/blog/post-grid";
import { Footer } from "@/components/layout/footer";
import { SiteShell } from "@/components/layout/site-shell";
import { registry } from "@/components/sections";
import { DROPPED_KEYS_IGNORE, findDroppedKeys } from "@/lib/dropped-keys";
import { buildDoiRequestBody } from "@/lib/newsletter";
import { listSourceItems } from "@/lib/parts/sources";
import { PARTS_VERSION } from "@/lib/parts/tokens";
import { createReaders } from "@/lib/readers";
import { BLOG_BASE_PATH, parseContent, type BlogIndexEntry } from "@/lib/schema";
import { blogSitemapEntries, pathAlternates } from "@/lib/seo";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";
import el from "@/messages/el.json";
import en from "@/messages/en.json";

await loadLazyComponents();

/**
 * RS-AUDIT-COMPONENTS second audit, batch s2-engine-c: the Worker's list id and start-up parse, the footer's
 * location line, the fixed blog route and the hours list of a site without hours. Each test draws the real producer
 * into the real consumer. His fixture (dr-deigmatias) must draw as before: the `BASELINE` hashes below were taken
 * from the draw of dfbea5c7, before any of these fixes.
 */

type Locale = "el" | "en";
type Readers = ReturnType<typeof createReaders>;

const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };

function draw(node: ReactNode, locale: Locale = "el"): string {
  const props = { locale, messages: locale === "el" ? el : en, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<
    typeof NextIntlClientProvider
  >;
  return renderToStaticMarkup(
    createElement(
      AppRouterContext.Provider,
      { value: router as never },
      createElement(PathnameContext.Provider, { value: `/${locale}/services` }, createElement(NextIntlClientProvider, props, node)),
    ),
  );
}

function setAt(tree: unknown, path: string, value: unknown): void {
  const keys = path.split(".");
  const last = keys.pop() as string;
  let node = tree as Record<string, unknown>;
  for (const key of keys) node = node[key] as Record<string, unknown>;
  node[last] = value;
}

function readersOf(source: unknown, edits: Record<string, unknown> = {}): Readers {
  const raw = structuredClone(source) as unknown;
  for (const [path, value] of Object.entries(edits)) setAt(raw, path, value);
  return createReaders(parseContent(raw), { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });
}

const FIXTURE = JSON.parse(readFileSync(new URL("./test-fixtures/dr-deigmatias/content.json", import.meta.url), "utf8")) as unknown;

function findElement(node: ReactNode, type: unknown): ReactElement<Record<string, unknown>> | null {
  for (const child of Children.toArray(node)) {
    const element = child as ReactElement<{ children?: ReactNode }>;
    if (element.type === type) return element;
    const inner = element.props && typeof element.props === "object" ? findElement(element.props.children, type) : null;
    if (inner) return inner;
  }
  return null;
}

/** The footer the shell hands on (the props the RSC payload carries), and its drawn HTML. */
function footerOf(readers: Readers, locale: Locale = "el") {
  const footer = findElement(SiteShell({ readers, locale, analytics: false, children: null }), Footer);
  assert.ok(footer, "SiteShell draws the footer");
  const props = footer.props as unknown as ComponentProps<typeof Footer>;
  return { props, html: draw(createElement(Footer, props), locale) };
}

const sha = (text: string) => createHash("sha256").update(text).digest("hex");

const POSTS: BlogIndexEntry[] = [
  { slug: "first", title: { el: "Πρώτο", en: "First" }, excerpt: { el: "α", en: "a" }, coverImage: null, tags: [], categories: [], status: "published", publishedAt: "2026-01-02", updatedAt: "2026-01-02" },
];
const postGridHtml = () =>
  draw(createElement(PostGrid, { posts: POSTS, covers: {}, locale: "el", emptyMessage: "Καμία", readMoreLabel: "Διαβάστε" }));

// --- ENGINE2-08 ------------------------------------------------------------------------------------------------

test("ENGINE2-08: a list id stored as digits text reaches Brevo as a number", () => {
  const body = (listId: string | number) => buildDoiRequestBody({ email: "a@b.gr", listId, templateId: 3, domain: "x.gr" });
  assert.deepEqual(body("12").includeListIds, [12]);
  assert.deepEqual(body(" 12 ").includeListIds, [12]);
  assert.deepEqual(body(12).includeListIds, [12]);
});

// --- ENGINE2-09 ------------------------------------------------------------------------------------------------

test("ENGINE2-09: the email module takes the Worker's parsed content from forms.ts instead of parsing it again", async () => {
  // A source scan: a cold isolate runs every module scope once, so the proof is that only forms.ts parses.
  const source = readFileSync(new URL("../worker/email.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /parseContent\(/);
  assert.match(source, /import \{[^}]*\bcontent\b[^}]*\} from "\.\/forms"/);
  assert.equal(typeof (await import("../worker/email")).composeEmail, "function", "the module still loads and exports its composer");
});

// --- ENGINE2-11 ------------------------------------------------------------------------------------------------

test("ENGINE2-11: the footer's location line joins the parts that exist and is left out when none does", () => {
  const withLocation = (edits: Record<string, unknown>) => ({ "site.footer.showLocation": true, ...edits });
  /** The text of the made-in line: the footer's last element that carries it. */
  const line = (edits: Record<string, unknown>) => {
    const html = footerOf(readersOf(doctorExample, withLocation(edits))).html;
    return [">Νέος Κόσμος, Αθήνα<", ">Αθήνα<", ">Νέος Κόσμος<"].find((textNode) => html.includes(textNode)) ?? null;
  };
  assert.equal(line({}), ">Νέος Κόσμος, Αθήνα<");
  assert.equal(line({ "contact.address.area": "" }), ">Αθήνα<");
  assert.equal(line({ "contact.address.city": "" }), ">Νέος Κόσμος<");
  assert.equal(line({ "contact.address.area": "", "contact.address.city": "" }), null);
});

// --- ENGINE2-13 ------------------------------------------------------------------------------------------------

test("ENGINE2-13: the blog lives at /blog: a stored basePath is not read, and cards, canonicals and the sitemap agree", () => {
  assert.equal(BLOG_BASE_PATH, "/blog");
  const parsed = parseContent({ ...(structuredClone(doctorExample) as object), blog: { enabled: true, basePath: "/articles" } });
  assert.ok(!("basePath" in parsed.blog), "the setting is gone from the document");
  assert.match(postGridHtml(), /href="(\/el)?\/blog\/first"/);
  const urls = blogSitemapEntries({ baseUrl: "https://x.gr", slugs: ["first"], categories: ["c"], tags: ["t"], locales: ["el"] }).map((entry) => entry.url);
  assert.deepEqual(urls, ["https://x.gr/el/blog", "https://x.gr/el/blog/first", "https://x.gr/el/blog/category/c", "https://x.gr/el/blog/tag/t"]);
});

test("ENGINE2-13: a document the old editor saved, with blog.basePath, is not reported as losing a key", () => {
  const raw = { ...(structuredClone(doctorExample) as object), blog: { enabled: true, categories: [], basePath: "/blog" } };
  assert.deepEqual(findDroppedKeys(raw, parseContent(raw), { ignore: DROPPED_KEYS_IGNORE }), []);
  assert.deepEqual(findDroppedKeys(raw, parseContent(raw)), ["blog.basePath"], "without the ignore it is the one key lost");
  // The prebuild step (scripts/check-dropped-keys.mjs) reads the same document and passes.
  const root = mkdtempSync(join(tmpdir(), "restoria-dropped-"));
  try {
    mkdirSync(join(root, "content"));
    writeFileSync(join(root, "content", "content.json"), JSON.stringify(raw));
    const result = spawnSync(process.execPath, ["--import", "tsx", join("scripts", "check-dropped-keys.mjs"), root], { cwd: process.cwd(), encoding: "utf8", timeout: 120_000 });
    assert.equal(result.status, 0, result.stderr);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// --- REGRESSION2-02 --------------------------------------------------------------------------------------------

test("REGRESSION2-02: a hours list on a site without opening hours draws nothing, not seven «Κλειστά»", () => {
  assert.deepEqual(listSourceItems("hours", readersOf(doctorExample, { "contact.hours": [] }), "el"), []);
  assert.equal(listSourceItems("hours", readersOf(doctorExample), "el").length, 7, "a site with hours keeps its seven rows");
});

test("REGRESSION2-02: a «Σύνθεση» section with an hours list draws its empty text, not «Κλειστά», on a site without hours", () => {
  const props = {
    partsVersion: PARTS_VERSION,
    root: {
      id: "root",
      kind: "box",
      children: [
        {
          id: "week",
          kind: "list",
          props: { source: "hours", display: "stack", empty: "Δεν έχουν οριστεί ώρες" },
          children: [{ id: "row", kind: "text", props: { text: { bind: "closed" } } }],
        },
      ],
    },
  };
  const drawSection = (readers: Readers) => draw(registry.parts({ props, locale: "el", as: "h2", readers }));
  const without = drawSection(readersOf(doctorExample, { "contact.hours": [] }));
  assert.ok(!without.includes(el.common.closed), "no «Κλειστά» row");
  assert.ok(without.includes("Δεν έχουν οριστεί ώρες"), "the empty text is drawn");
  assert.ok(drawSection(readersOf(doctorExample)).includes(el.common.closed), "a site with hours keeps its closed days");
});

// --- dr-deigmatias draws as before -----------------------------------------------------------------------------

/**
 * sha256 of each draw on dfbea5c7. RS-COMPACT-WIDTHS: the three footer HTML values are the draws with ` w-fit max-w-full` added to the footer's
 * phone and e-mail links; with exactly those two class names taken out again they are the dfbea5c7 values.
 * UXF-09: the three footer HTML values also carry `method="post" noValidate=""` on the footer's newsletter `<form>` (no details in the address
 * bar without scripts; the field answers in the site's words); the props are untouched.
 * UXF-09 re-review R2: the three footer HTML values also carry ` disabled=""` on the newsletter's send button and its `<noscript><p class="text-sm">…JavaScript.</p></noscript>`
 * line above the form; with exactly those two taken out again they are the values before (checked by hashing the draws with both taken out).
 * UXF-36: the three footer HTML values carry the newsletter button's solid gold focus outline (`BUTTON_BASE`: `focus-visible:outline-2 focus-visible:outline-offset-2
 * focus-visible:outline-gold`, was `outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50`); with the old classes put back they are
 * the values before (checked by running this test with them), and the props are untouched.
 * UXF-37: the three footer HTML values carry the new-tab notice in the aria-labels of the external social links («Κλείστε ραντεβού στο DoctorAnytime (ανοίγει σε νέα καρτέλα)»); the props are untouched.
 * UXF2-B6-A (B6-06): the three footer HTML values carry `target="_blank" rel="noopener noreferrer"` and the hidden new-tab notice on the newsletter's Privacy Policy link, so a typed address survives
 * the click (drk-visible: the link opens a new tab); the props and every other value are untouched (the three props and the hours, sitemap, alternates and post-grid values are the ones before).
 * UXF-33: the footer carries the seat line (`legalIdentity.registeredAddress`; the office-address fallback was removed by the Owner on 2026-11-22, see below), so the five footer values (HTML and props) are the
 * draws with that line; with `legalIdentity` set back to null the props and the HTML are the values before (checked by running this test with `site-shell.tsx`
 * handing the footer `null`).
 * UXF2-B6-C (B6-08): the three footer HTML values carry the footer's link to the other language («English», twice: the legal row and the no-JavaScript list; `<a hrefLang="en" lang="en" … href="/en/services">English</a>`), and the two
 * footer props values carry `locales` (["el", "en"]); with exactly those two anchors taken out of the HTML again the three HTML values are the ones before (checked by running this test with them taken out).
 * UXF2-B6-C review: one anchor only, after the legal links, the two sharing one `<div class="flex flex-wrap justify-center gap-x-5 gap-y-1">` (the last row keeps its two
 * items); no copy in the no-JavaScript list. The props values are unchanged by that.
 * UXF2-B6-D: the three footer HTML values carry (B6-18) the newsletter field's visible label («Το email σας» / "Your email"; no placeholder or aria-label; the field sits in a wrapper) and (B6-16) the hide
 * rules on the footer's phone and address rows (`[body:has([data-page-phone])_&]:hidden`; drk-visible on a page that prints them); the props are untouched.
 * UXF2-B6-D review: the three HTML values also carry `:not(dialog_*)` in the footer's hours, grid, phone and address rules (R7: a pop-up's contact section does not count) and the Viber
 * circle's «(χρειάζεται την εφαρμογή Viber)» / "(needs the Viber app)" in its name and tooltip (R4); the props are untouched (checked by a before/after dump against 07cdfa95).
 * UXF-42: `footerHtmlEn` is the footer with the fixture's newsletter text "Office news…" (was "Practice news…", the repository fixture only); the engine is
 * unchanged (with the fixture before that change, engine-s2b's English home page, footer included, draws its value before).
 * Owner 2026-11-22: the footer no longer prints the office address as the legal seat (UXF-33's fallback removed; the fixture has no legal
 * block), so every value with the footer drops that one line.
 * RS-UI-C06: the three footer HTML values carry `inputMode="email" spellCheck="false"` on the newsletter's e-mail field; with exactly those taken out again they are the
 * values before (checked by running this test with them taken out), and the props are untouched.
 * AUD-06-b-002: the blog index's entries come first; without them the value is the one before; dr-deigmatias' blog is off, so his sitemap is unchanged.
 * Re-recorded RS-AUD-03-x-t: only class strings (min-w-0 / wrap) changed; layout gate 0 box differences on dr-deigmatias.
 * Re-recorded RS-AUD-03-x-yc: the three footer HTML values only; ` [overflow-wrap:anywhere]` on the footer phone and e-mail links and `max-w-full [overflow-wrap:anywhere]`
 * on the copyright `<p>`; with exactly those taken out again they are the values before.
 * Re-recorded RS-AUD-03-x-yb: the post cards only; `min-w-0` on the grid item, `h-auto min-h-5 max-w-full py-0 whitespace-normal [overflow-wrap:anywhere]` on the category badge and
 * `[overflow-wrap:anywhere]` on the title; with exactly those taken out again the value is the one before (checked by running this test with them taken out).
 * Re-recorded RS-AUD-10-x-y: the three footer HTML values; the newsletter's `<noscript>` line is RS-AUD-10-x-e's new sentence (AUD-10-a-006); with the two
 * sentences before put back the values are the ones before (checked by running this test with them put back).
 */
const BASELINE: Record<string, string> = {
  footerHtmlEl: "e692b3b30ab10a80dfbba0f3270ac6f630afbdfcbae9562931fbdf9fb1247aa4",
  footerPropsEl: "ea4fb6e18920f2bc3e838000194b0473e5fc06ee68900f80a09c22b13f5c4571",
  footerHtmlElLocation: "e6381ced74e798c153f0031614eb9b886b6193356d961b816bc9ccdf4b3a515a",
  footerPropsElLocation: "cc0e475fe2aabd1c4794838bcd77ddadef98d1221cf34be48bbbadb797bcc382",
  footerHtmlEn: "048dfae94451306c712b4be963bde4b3785f186dcdb9ff1032b6e6e04f1dc0f5",
  hoursEl: "9fbb81ce5f2551b7c2cea291ac0989770821dfa1220e39082d5c890e47a5f655",
  hoursEn: "7ef07965ea9a1bed06aa1a32e2a4214ff15d97dde247395a9916b0aa0dff38ae",
  blogSitemap: "6ad8d21286b6ef4ffab349c4edd3d74f65f5281b4f83d3c1b271a420683335c6",
  pathAlternates: "ac40c514ae8aeb3cf0874662b809f08d375ffe19303bd567cde67c74af32539f",
  // AUD-04-e-003: a card without a cover no longer draws the empty `bg-accent` cover box.
  postGrid: "98cd9f4fcfea6992c350cec6c1590d66f4ea87add8e5f851a024150c0225adb4",
};

test("dr-deigmatias: the footer, its props (the RSC payload), the hours rows and the post cards draw as on dfbea5c7", (t) => {
  // The footer prints the publish month («last updated»): the baselines were recorded in November 2026, so the clock is pinned there.
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 10, 15, 12) });
  const his = readersOf(FIXTURE);
  const hisWithLocation = readersOf(FIXTURE, { "site.footer.showLocation": true });
  const footerEl = footerOf(his);
  const footerElLocation = footerOf(hisWithLocation);
  const actual: Record<string, string> = {
    footerHtmlEl: sha(footerEl.html),
    footerPropsEl: sha(JSON.stringify(footerEl.props)),
    footerHtmlElLocation: sha(footerElLocation.html),
    footerPropsElLocation: sha(JSON.stringify(footerElLocation.props)),
    footerHtmlEn: sha(footerOf(his, "en").html),
    hoursEl: sha(JSON.stringify(listSourceItems("hours", his, "el"))),
    hoursEn: sha(JSON.stringify(listSourceItems("hours", his, "en"))),
    blogSitemap: sha(JSON.stringify(blogSitemapEntries({ baseUrl: "https://x.gr", slugs: ["a"], categories: ["c"], tags: ["t"] }))),
    pathAlternates: sha(JSON.stringify(pathAlternates("el", "/blog/a"))),
    postGrid: sha(postGridHtml()),
  };
  assert.deepEqual(actual, BASELINE);
});
