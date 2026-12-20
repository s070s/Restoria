import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import sitemap from "@/app/sitemap";
import contentJson from "../../content/content.json";
import doctorExample from "../../content/examples/doctor.content.json";
import { routablePages } from "@/lib/page-rules";
import { BLOG_PLACEHOLDER_PATHS } from "@/lib/blog-path";
import { CLEAN_ADDRESS_REDIRECT_LINES } from "@/lib/redirect-check";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import { SECTION_TYPE_SET } from "@/lib/section-types";
import { sitemapEntries } from "@/lib/seo";
import { SERVICE_PLACEHOLDER_SLUG } from "@/lib/service-pages";

/** What every `_redirects` ends with: the permanent clean-address lines (SITE-012). */
const CLEAN = CLEAN_ADDRESS_REDIRECT_LINES.map((line) => `${line}\n`).join("");
/** The language-less page rules of the base document below (SEO-22): its two service pages, no hub page; they come right before the clean-address lines. */
const LOCALE_LESS_LINES = ["/services/cystoscopy /el/services/cystoscopy 301", "/services/consultation /el/services/consultation 301"];
const LOCALE_LESS = LOCALE_LESS_LINES.map((line) => `${line}\n`).join("");

/**
 * Service pages (`/services/<slug>`, plan 33) in the places that enumerate the site's pages: the sitemap, and the
 * build-output scripts `prune-disabled-pages`, `emit-redirects` (its live-path guard), `audit-routes`, plus the
 * `audit-content` report rows. The doctor site has NO `/services` (hub) page (BATCH-SPEC §7), so the base document
 * below has none; the hub variants (present, disabled) prove the service pages do not depend on it. The scripts are
 * exercised for real: each takes an optional repo-root argument, so the test builds a temp root (`content/content.json`
 * + an `out/` of empty files) and runs the script as a child process.
 */
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const BASE = "https://example.test";

// A JSON document edited by field name.
type Doc = Record<string, any>;
const SERVICES = [
  { slug: "cystoscopy", name: { el: "Κυστεοσκόπηση", en: "Cystoscopy" }, description: { el: "Α", en: "A" }, duration: 30, icon: null,
    image: "content/media/services/cystoscopy.jpg", body: { el: "Κείμενο.", en: "Text." } },
  { slug: "consultation", name: { el: "Συμβουλή", en: "Consultation" }, description: { el: "Β", en: "B" }, duration: null, icon: null },
];
/** A doctor document with two services and NO `services` hub page (the doctor site's shape): the `services` section sits on the home page. */
function doctorDoc(edit?: (d: Doc) => void): Doc {
  const d = structuredClone(doctorExample) as Doc;
  d.pages = [{ slug: "home", enabled: true, sections: [{ type: "services", props: {} }] }];
  d.practice.services = structuredClone(SERVICES);
  edit?.(d);
  return d;
}
const withHub = (d: Doc) => { d.pages.push({ slug: "services", enabled: true, sections: [{ type: "services", props: {} }] }); };
const hubOff = (d: Doc) => { withHub(d); d.pages[d.pages.length - 1].enabled = false; };
const noServices = (d: Doc) => { d.practice.services = []; };
const readersOf = (doc: Doc) => createReaders(parseContent(doc), { assertSample: false });
const routableOf = (readers: ReturnType<typeof readersOf>) =>
  routablePages(
    readers.content.pages.map((p) => ({ slug: p.slug, enabled: p.enabled, sections: readers.getPage(p.slug, "el")?.sections ?? [] })),
    SECTION_TYPE_SET,
  );

const ROUTES = [
  { slug: "services/cystoscopy", path: "/services/cystoscopy", sectionBuilt: false },
  { slug: "services/consultation", path: "/services/consultation", sectionBuilt: false },
];

test("getServiceRoutes: one route per service, in list order, locale-free, never a section-built page - with no hub page", () => {
  assert.deepEqual(readersOf(doctorDoc()).getServiceRoutes(), ROUTES);
});

test("getServiceRoutes does not depend on the hub: present, disabled or absent gives the same routes", () => {
  for (const edit of [withHub, hubOff]) assert.deepEqual(readersOf(doctorDoc(edit)).getServiceRoutes(), ROUTES);
});

test("getServiceRoutes is [] only when there are no services", () => {
  assert.deepEqual(readersOf(doctorDoc(noServices)).getServiceRoutes(), []);
  assert.deepEqual(readersOf(doctorDoc((d) => { noServices(d); withHub(d); })).getServiceRoutes(), [], "a hub page does not make pages appear");
});

test("sitemap: the service pages are listed once per locale with el/en/x-default alternates, hub page or not", () => {
  for (const edit of [undefined, withHub, hubOff]) {
    const readers = readersOf(doctorDoc(edit));
    const routable = routableOf(readers);
    const entries = sitemapEntries({ baseUrl: BASE, pages: [...routable, ...readers.getServiceRoutes()] });
    assert.equal(entries.length, (routable.length + 2) * 2, "every service page is listed, in each locale");
    const cysto = entries.find((e) => e.url === `${BASE}/el/services/cystoscopy`);
    assert.ok(cysto, "the service page is listed");
    assert.ok(entries.some((e) => e.url === `${BASE}/en/services/cystoscopy`), "and under /en, with its own <url>");
    assert.deepEqual(cysto.alternates?.languages, {
      el: `${BASE}/el/services/cystoscopy`,
      en: `${BASE}/en/services/cystoscopy`,
      "x-default": `${BASE}/el/services/cystoscopy`,
    });
    assert.equal(cysto.priority, 0.7);
    assert.ok(!JSON.stringify(entries).includes(SERVICE_PLACEHOLDER_SLUG));
    assert.equal(entries.some((e) => e.url === `${BASE}/el/services`), edit === withHub, "the hub itself is listed only while it is routable");
  }
});

// The instance's own document: the doctor's lists its real services.
test("sitemap(): exactly the instance's service pages carry a /services/ url", () => {
  const services = sitemap().filter((e) => e.url.includes("/services/"));
  const expected = (contentJson.vertical === "doctor" ? createReaders(parseContent(contentJson), { assertSample: false }).getServiceRoutes() : [])
    .map((r) => r.path);
  assert.deepEqual(services.map((e) => new URL(e.url).pathname), expected.flatMap((path) => [`/el${path}`, `/en${path}`]));
});

// ---- the scripts, run for real against a temp root ----------------------------------------------------------------
function withRoot<T>(doc: object, outFiles: readonly string[], run: (root: string) => T): T {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "restoria-svc-"));
  try {
    fs.mkdirSync(path.join(root, "content"), { recursive: true });
    fs.writeFileSync(path.join(root, "content", "content.json"), JSON.stringify(doc));
    fs.mkdirSync(path.join(root, "out"), { recursive: true });
    for (const file of outFiles) {
      fs.mkdirSync(path.dirname(path.join(root, "out", file)), { recursive: true });
      fs.writeFileSync(path.join(root, "out", file), "");
    }
    return run(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}
function runScript(script: string, root: string) {
  // The first argument of `audit-routes.mjs` is the export to check (`out/`, as it has always been), the repo root is its
  // second; the other three scripts take the repo root as their first argument.
  const args = script === "audit-routes.mjs" ? [path.join(root, "out"), root] : [root];
  // The timeout turns a script that never ends into a failed run (`status` null) instead of a stuck suite.
  return spawnSync(process.execPath, ["--import", "tsx", path.join("scripts", script), ...args], { cwd: REPO, encoding: "utf8", timeout: 120_000 });
}
function filesUnder(dir: string, base = dir): string[] {
  return fs.readdirSync(dir, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? filesUnder(path.join(dir, e.name), base) : [path.relative(base, path.join(dir, e.name)).split(path.sep).join("/")]))
    .sort();
}
const LOCALES = ["el", "en"];
/** What `next build` leaves for the home page, and for the hub page `services` (its page, its text payload, the RSC dir). */
const HOME = LOCALES.map((l) => `${l}.html`);
const HUB = LOCALES.flatMap((l) => [`${l}/services.html`, `${l}/services.txt`, `${l}/services/__next._tree.txt`]);
/** One page + text payload + RSC file per service page. */
const PAGES = (slugs: readonly string[]) =>
  LOCALES.flatMap((l) => slugs.flatMap((s) => [`${l}/services/${s}.html`, `${l}/services/${s}.txt`, `${l}/services/${s}/__next._tree.txt`]));
/** The throwaway page the route emits when there is no service to render. */
const PLACEHOLDER = LOCALES.flatMap((l) => [
  `${l}/services/${SERVICE_PLACEHOLDER_SLUG}.html`, `${l}/services/${SERVICE_PLACEHOLDER_SLUG}.txt`, `${l}/services/${SERVICE_PLACEHOLDER_SLUG}/__next._tree.txt`,
]);
const SLUGS = SERVICES.map((s) => s.slug);
const sorted = (...lists: string[][]) => lists.flat().sort();
const prune = (doc: Doc, files: readonly string[]) =>
  withRoot(doc, files, (root) => {
    const r = runScript("prune-disabled-pages.mjs", root);
    assert.equal(r.status, 0, r.stderr + r.stdout);
    return filesUnder(path.join(root, "out"));
  });

test("prune: hub page + services -> nothing under services/ is removed", () => {
  const files = [...HOME, ...HUB, ...PAGES(SLUGS)];
  assert.deepEqual(prune(doctorDoc(withHub), files), sorted(files));
});

test("prune: hub page, zero services -> only the placeholder goes; the hub and its RSC files stay", () => {
  const left = prune(doctorDoc((d) => { withHub(d); noServices(d); }), [...HOME, ...HUB, ...PLACEHOLDER]);
  assert.deepEqual(left, sorted(HOME, HUB));
});

test("prune: hub page REMOVED + services present -> the hub's services.html/.txt go, every service page and the services/ directory stay", () => {
  const stray = LOCALES.flatMap((l) => [`${l}/services.html`, `${l}/services.txt`]);
  const left = prune(doctorDoc(), [...HOME, ...stray, ...PAGES(SLUGS)]);
  assert.deepEqual(left, sorted(HOME, PAGES(SLUGS)));
});

test("prune: hub page DISABLED + services present -> same: the generic disabled-page rule must not rm -r services/", () => {
  const stray = LOCALES.flatMap((l) => [`${l}/services.html`, `${l}/services.txt`]);
  const left = prune(doctorDoc(hubOff), [...HOME, ...stray, ...PAGES(SLUGS)]);
  assert.deepEqual(left, sorted(HOME, PAGES(SLUGS)));
});

test("prune: no services and no hub (a doctor without services) -> the whole services subtree goes", () => {
  const left = prune(doctorDoc(noServices), [...HOME, ...PLACEHOLDER, ...LOCALES.map((l) => `${l}/services/__next._tree.txt`)]);
  assert.deepEqual(left, sorted(HOME));
});

test("prune: no services and the hub page DISABLED -> the whole subtree goes too", () => {
  const left = prune(doctorDoc((d) => { hubOff(d); noServices(d); }), [...HOME, ...HUB, ...PLACEHOLDER]);
  assert.deepEqual(left, sorted(HOME));
});

/** What `next build` leaves for the blog's three routes when nothing is listed: page, text payload and folder, per language. */
const BLOG_PLACEHOLDER_FILES = LOCALES.flatMap((l) =>
  BLOG_PLACEHOLDER_PATHS.flatMap((p) => [`${l}/${p}.html`, `${l}/${p}.txt`, `${l}/${p}/__next._tree.txt`]),
);
const BLOG_INDEX = LOCALES.flatMap((l) => [`${l}/blog.html`, `${l}/blog.txt`]);
const blogOn = (d: Doc) => { d.blog = { enabled: true, categories: [] }; };

test("prune: blog on with no posts, categories or tags -> the three placeholders (.html, .txt, folder, both languages) go, blog.html and blog.txt stay", () => {
  const left = prune(doctorDoc(blogOn), [...HOME, ...BLOG_INDEX, ...BLOG_PLACEHOLDER_FILES]);
  assert.deepEqual(left, sorted(HOME, BLOG_INDEX));
});

test("prune: blog on with one real post -> its files stay while the placeholders go", () => {
  const post = LOCALES.flatMap((l) => [`${l}/blog/first-post.html`, `${l}/blog/first-post.txt`]);
  const left = prune(doctorDoc(blogOn), [...HOME, ...BLOG_INDEX, ...post, ...BLOG_PLACEHOLDER_FILES]);
  assert.deepEqual(left, sorted(HOME, BLOG_INDEX, post));
});

test("prune: the editor's own icon (public/restoria.ico) never ships with a client site (plan 39 A19)", () => {
  const left = prune(doctorDoc(), [...HOME, "restoria.ico", "favicon.ico"]);
  assert.deepEqual(left, sorted(HOME, ["favicon.ico"]));
});

test("public/ holds no create-next-app scaffold files (plan 39 A19)", () => {
  for (const name of ["file.svg", "globe.svg", "next.svg", "window.svg"]) {
    assert.equal(fs.existsSync(path.join(REPO, "public", name)), false, name);
  }
});

const redirect = (from: string) => ({ from, to: "/el/contact", permanent: true });
const emit = (doc: Doc) => withRoot(doc, [], (root) => {
  const r = runScript("emit-redirects.mjs", root);
  return { status: r.status, out: r.stdout + r.stderr, file: fs.existsSync(path.join(root, "out", "_redirects")) };
});

test("emit-redirects: a redirect FROM a live service page is refused, in either locale, hub page or not", () => {
  for (const edit of [undefined, withHub, hubOff]) {
    for (const from of ["/el/services/cystoscopy", "/en/services/consultation"]) {
      const r = emit(doctorDoc((d) => { edit?.(d); d.redirects = [redirect(from)]; }));
      assert.equal(r.status, 1, r.out);
      assert.ok(r.out.includes(from), "the message names the colliding path");
      assert.equal(r.file, false);
    }
  }
});

test("emit-redirects: a redirect from an unrelated path, or from a service URL when there are no services (a 404), is written", () => {
  const ok = emit(doctorDoc((d) => { d.redirects = [redirect("/el/old-page")]; }));
  assert.equal(ok.status, 0, ok.out);
  assert.equal(ok.file, true);
  const gone = emit(doctorDoc((d) => { noServices(d); d.redirects = [redirect("/el/services/cystoscopy")]; }));
  assert.equal(gone.status, 0, "no services, so /el/services/cystoscopy is a 404 and may be redirected: " + gone.out);
});

// Review round 2 of plan 34's wave C: Cloudflare trims a `_redirects` line and splits it on white space, so the
// guard has to read a path the same way — `/el/services/cystoscopy ` is the rule for the live page itself.
test("emit-redirects: white space around the old path does not get a redirect FROM a live page past the guard", () => {
  for (const from of ["/el/services/cystoscopy ", " /el/services/cystoscopy", "\t/en/services/consultation\t", "/el "]) {
    const r = emit(doctorDoc((d) => { d.redirects = [redirect(from)]; }));
    assert.equal(r.status, 1, JSON.stringify(from) + ": " + r.out);
    assert.ok(r.out.includes(from.trim()), "the message names the colliding path");
    assert.equal(r.file, false);
  }
});

test("emit-redirects: a pattern that covers a live page, and a redirect over the editor's address or the site's files, are refused", () => {
  for (const [from, covers] of [["/*", "/el"], ["/el/services/*", "/el/services/cystoscopy"], ["/en/services/:ypiresia", "/en/services/cystoscopy"], ["/admin", "/admin"], ["/admin/*", "/admin/preview"], ["el/services/cystoscopy", "/el/services/cystoscopy"], ["/_next/*", "/_next/"]]) {
    const r = emit(doctorDoc((d) => { d.redirects = [redirect(from)]; }));
    assert.equal(r.status, 1, from + ": " + r.out);
    assert.ok(r.out.includes(`  ${from} -> /el/contact`), "the message names the row");
    if (covers !== from) assert.ok(r.out.includes(`(covers ${covers})`), from + ": and an address it covers — " + r.out);
    assert.equal(r.file, false);
  }
  const ok = emit(doctorDoc((d) => { d.redirects = [redirect("/palia/*"), redirect("/administrator")]; }));
  assert.equal(ok.status, 0, "a pattern over no live address is an ordinary redirect: " + ok.out);
});

// Review round 3 of wave C: the guard matched a path with a backtracking RegExp, so a stored row of many `*`
// kept the postbuild step spinning until the CI job timed out (`runScript` ends such a run after two minutes).
test("emit-redirects: a path of many `*` is judged at once and written as any other rule", () => {
  const r = emit(doctorDoc((d) => { d.redirects = [redirect(`/${"*".repeat(30)}!`), redirect(`/el/${"*a".repeat(12)}b`)]; }));
  assert.equal(r.status, 0, r.out);
  assert.equal(r.file, true);
});

test("emit-redirects: a line is written per complete redirect, each end trimmed; a row that is not one is left out and named", () => {
  const lines = (redirects: unknown[]) => withRoot(doctorDoc((d) => { d.redirects = redirects as Doc["redirects"]; }), [], (root) => {
    const r = runScript("emit-redirects.mjs", root);
    const file = path.join(root, "out", "_redirects");
    return { status: r.status, out: r.stdout + r.stderr, text: fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null };
  });
  const written = lines([
    { from: " /el/old-page ", to: "/el/contact\t", permanent: true },
    { from: "/el/older", to: "/el", permanent: false },
    // Not rules: to the host's parser the first would read as the redirect from the live `/el/services/cystoscopy` to `/el`.
    { from: "/el/services/cystoscopy /el", to: "", permanent: true },
    { from: "", to: "/el", permanent: true },
    { from: "/el/pa lia", to: "/el", permanent: true },
  ]);
  assert.equal(written.status, 0, written.out);
  // Plan 40 A15: the root rule always comes first; the rows' own lines are unchanged.
  assert.equal(written.text, `/ /el 302\n/el/old-page /el/contact 301\n/el/older /el 302\n${LOCALE_LESS}${CLEAN}`);
  assert.match(written.out, /WARNING — left out/);
  assert.ok(written.out.includes('"/el/services/cystoscopy /el"') && written.out.includes('"/el/pa lia"'), "each row left out is named");
  assert.match(written.out, /wrote 2 redirect\(s\) and the root rule/);

  const none = lines([{ from: "/el/palia", to: "", permanent: true }]);
  assert.equal(none.status, 0, none.out);
  assert.equal(none.text, `/ /el 302\n${LOCALE_LESS}${CLEAN}`, "no complete redirect: only the root rule (and the language-less and clean-address lines)");
});

// Plan 40 A15: `/` is answered by the host, before any page or script loads. The page `src/app/(root-redirect)/page.tsx` (a meta
// refresh) stays as the fallback for a host that ignores `_redirects`.
test("emit-redirects: a site with no redirects at all still gets the rule that sends / to the default language", () => {
  for (const redirects of [undefined, []]) {
    const r = withRoot(doctorDoc((d) => { if (redirects) d.redirects = redirects; else delete d.redirects; }), [], (root) => {
      const run = runScript("emit-redirects.mjs", root);
      const file = path.join(root, "out", "_redirects");
      return { status: run.status, out: run.stdout + run.stderr, text: fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null };
    });
    assert.equal(r.status, 0, r.out);
    assert.equal(r.text, `/ /el 302\n${LOCALE_LESS}${CLEAN}`);
    assert.match(r.out, /wrote 0 redirect\(s\) and the root rule \(\/ \/el 302\)/);
  }
});

test("emit-redirects: a stale _redirects file is replaced, never appended to", () => {
  const text = withRoot(doctorDoc((d) => { d.redirects = [redirect("/el/old-page")]; }), [], (root) => {
    fs.writeFileSync(path.join(root, "out", "_redirects"), "/el/gone /el 301\n");
    for (let run = 0; run < 2; run += 1) assert.equal(runScript("emit-redirects.mjs", root).status, 0);
    return fs.readFileSync(path.join(root, "out", "_redirects"), "utf8");
  });
  assert.equal(text, `/ /el 302\n/el/old-page /el/contact 301\n${LOCALE_LESS}${CLEAN}`);
});

// Plan 40 A22: the host drops a rule past its limits with a warning only its own log shows; the build names it.
test("emit-redirects: rows the host will ignore are named in the log, still written, and never fail the build", () => {
  const rows = [
    { from: "/a/*/*", to: "/el/contact", permanent: true },
    { from: "/el/palia", to: "/el/contact", permanent: true },
    ...Array.from({ length: 101 }, (_, number) => ({ from: `/old/${number}/*`, to: "/el/contact", permanent: true })),
  ];
  const run = withRoot(doctorDoc((d) => { d.redirects = rows; }), [], (root) => {
    const result = runScript("emit-redirects.mjs", root);
    return { status: result.status, out: result.stdout + result.stderr, text: fs.readFileSync(path.join(root, "out", "_redirects"), "utf8") };
  });
  assert.equal(run.status, 0, run.out);
  assert.match(run.out, /WARNING — the host will ignore 2 redirect\(s\)/);
  assert.match(run.out, /redirect 1: more than one \* in the old path/);
  assert.match(run.out, /redirect 103: over the limit of 100 rules with \* or :name/);
  assert.equal(run.text.split("\n").length - 1, 1 + rows.length + LOCALE_LESS_LINES.length + CLEAN_ADDRESS_REDIRECT_LINES.length, "the root rule and every row, the ignored ones too");
  const quiet = emit(doctorDoc((d) => { d.redirects = [redirect("/el/old-page")]; }));
  assert.ok(!quiet.out.includes("will ignore"), "a list within the limits says nothing");
});

test("emit-redirects: a site's own rule for / replaces the automatic one, so no path has two rules", () => {
  const written = (rows: unknown[]) => withRoot(doctorDoc((d) => { d.redirects = rows as Doc["redirects"]; }), [], (root) => {
    const run = runScript("emit-redirects.mjs", root);
    return { status: run.status, out: run.stdout + run.stderr, text: fs.readFileSync(path.join(root, "out", "_redirects"), "utf8") };
  });
  const own = written([{ from: " / ", to: "/en", permanent: false }, redirect("/el/old-page")]);
  assert.equal(own.status, 0, own.out);
  assert.equal(own.text, `/ /en 302\n/el/old-page /el/contact 301\n${LOCALE_LESS}${CLEAN}`);
  assert.match(own.out, /the site's own rule for \/ included/);
  // A row for / that is no rule (no new path) does not count: the automatic line stays.
  const half = written([{ from: "/", to: "", permanent: true }]);
  assert.equal(half.text, `/ /el 302\n${LOCALE_LESS}${CLEAN}`);
});

// SEO-22: a language-less address of a live page leads to the default language's page; the site's own row for it wins.
test("emit-redirects: every live page gets its language-less address as a permanent rule, after the site's own rows; a hub page adds its own", () => {
  const written = (edit: (d: Doc) => void) => withRoot(doctorDoc(edit), [], (root) => {
    const run = runScript("emit-redirects.mjs", root);
    return { status: run.status, out: run.stdout + run.stderr, lines: fs.readFileSync(path.join(root, "out", "_redirects"), "utf8").split("\n") };
  });
  const hub = written(withHub);
  assert.equal(hub.status, 0, hub.out);
  assert.ok(hub.lines.includes("/services /el/services 301"), "the hub page");
  assert.ok(hub.lines.includes("/services/cystoscopy /el/services/cystoscopy 301"));
  assert.match(hub.out, /3 language-less page rules/);

  // The site's own row for the same address stays the only one for it, and comes first.
  const own = written((d) => { d.redirects = [{ from: "/services/cystoscopy", to: "/el/contact", permanent: true }]; });
  assert.equal(own.status, 0, own.out);
  assert.deepEqual(own.lines.filter((line) => line.startsWith("/services/cystoscopy ")), ["/services/cystoscopy /el/contact 301"]);
  assert.ok(own.lines.includes("/services/consultation /el/services/consultation 301"));
});

test("audit-routes: out/ must hold exactly the routable pages plus one page per service, hub page or not", () => {
  const audit = (doc: Doc, out: readonly string[]) => withRoot(doc, out, (root) => {
    const r = runScript("audit-routes.mjs", root);
    return { status: r.status, out: r.stdout + r.stderr };
  });
  // out/ built from the routes themselves (`path === "" ? <locale>.html : <locale><path>.html`), which is how Next writes them
  const filesFor = (doc: Doc) => {
    const readers = readersOf(doc);
    return LOCALES.flatMap((l) => [...routableOf(readers), ...readers.getServiceRoutes()].map((r) => (r.path === "" ? `${l}.html` : `${l}${r.path}.html`)));
  };
  for (const edit of [undefined, withHub]) {
    const doc = doctorDoc(edit);
    const complete = audit(doc, filesFor(doc));
    assert.equal(complete.status, 0, complete.out);
  }
  const doc = doctorDoc();
  const files = filesFor(doc);
  const missing = audit(doc, files.filter((f) => f !== "el/services/cystoscopy.html"));
  assert.equal(missing.status, 1);
  assert.ok(missing.out.includes("/el/services/cystoscopy"));
  const stray = audit(doc, [...files, `el/services/${SERVICE_PLACEHOLDER_SLUG}.html`]);
  assert.equal(stray.status, 1, "a placeholder the prune step missed must fail the audit");
  assert.ok(stray.out.includes(SERVICE_PLACEHOLDER_SLUG));
  const hubLeftover = audit(doc, [...files, "el/services.html"]);
  assert.equal(hubLeftover.status, 1, "a services.html without a hub page is unexpected");
  assert.ok(hubLeftover.out.includes("/el/services"));
});

const auditContent = (doc: Doc) => withRoot(doc, [], (root) => {
  const r = runScript("audit-content.mjs", root);
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
});

test("audit-content: two non-blocking rows count the services without a photo and without text, and name them", () => {
  for (const edit of [undefined, withHub]) {
    const lines = auditContent(doctorDoc(edit)).split("\n");
    const photo = lines.findIndex((l) => l.includes("services with no photo"));
    const body = lines.findIndex((l) => l.includes("services with no text of their own"));
    assert.ok(photo >= 0 && body >= 0, lines.join("\n"));
    assert.match(lines[photo], /\b1 \/ 2\b/);
    assert.ok(lines[photo + 1].includes("consultation") && !lines[photo + 1].includes("cystoscopy"));
    assert.match(lines[body], /\b1 \/ 2\b/);
    assert.ok(lines[body + 1].includes("consultation"));
  }
});

test("audit-content: no service rows for a document without services", () => {
  const out = auditContent(doctorDoc(noServices));
  assert.ok(!out.includes("services with no"));
});
