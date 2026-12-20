/**
 * Which addresses of a site are live pages, and which redirects take one over (plan 20 task 11; plan 34).
 *
 * A `redirects[].from` that is the address of a live page — or a pattern that covers one, the editor's own
 * address or the folder of the site's files — would have the host redirect a real page away from itself (or
 * leave every page without its scripts and styles), so the build refuses it:
 * `scripts/emit-redirects.mjs` (postbuild) exits 1, and nothing is deployed until the row is fixed. The
 * editor knows the collision before any build, so it holds «Δημοσίευση» back and
 * says why (`redirectProblem`, a derived notice of the editor frame) and warns under the list
 * (`redirectWarnings`, `field-specs/site.ts`). One implementation serves all three: a rule that lives in two
 * places is a build that fails where the editor saw nothing.
 *
 * Structural input, no schema import: the build script feeds it the raw JSON, the editor the parsed document
 * on every render, without pulling zod in.
 */
import { BLOG_BASE_PATH } from "./blog-path";
import { servicePagesEnabled, servicePath } from "./service-pages";
import { ui } from "./ui-text";

/** The site's locales, for callers that cannot import `src/i18n/routing.ts` (a test holds the two equal). */
export const SITE_LOCALES: readonly string[] = ["el", "en"];

/** The parts of a document the check reads. */
export interface RedirectSource {
  vertical?: string;
  pages?: readonly { slug: string; enabled?: boolean }[];
  practice?: { services?: readonly { slug: string }[] };
  redirects?: readonly { from: string; to: string }[];
  blog?: { enabled?: boolean };
}

/**
 * Every address the site serves a page at, per locale: each enabled page (`/el`, `/el/<slug>`) and, on a
 * doctor's site with services, each service's own page (`/el/services/<slug>`) — those exist whether or not
 * the `services` page does.
 */
export function liveSitePaths(doc: RedirectSource, locales: readonly string[] = SITE_LOCALES): Set<string> {
  const live = new Set<string>();
  const services = doc.practice?.services ?? [];
  const servicePages = servicePagesEnabled(doc.vertical ?? "", services.length) ? services : [];
  for (const locale of locales) {
    for (const page of doc.pages ?? []) {
      if (page.enabled !== false) live.add(page.slug === "home" ? `/${locale}` : `/${locale}/${page.slug}`);
    }
    for (const service of servicePages) live.add(`/${locale}${servicePath(service.slug)}`);
  }
  return live;
}

/**
 * One end of a redirect as the host reads it: without the white space around it. Cloudflare's `_redirects`
 * parser trims each line and splits it on white space, so a path stored as `/el/about ` (a pasted trailing
 * space, a tab) is the rule for `/el/about`. Everything that judges or writes a redirect — the rule and the
 * collision check below, the list's warnings, the build script's lines — reads the path through here, so none
 * of them can take a padded path for a different one. (`writeRedirects`, `field-specs/site.ts`, also stores it
 * this way.)
 */
export function redirectPath(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * The rule a row makes — its two ends as the host reads them — or `null` for a row that makes none: an empty
 * end, or white space inside one. The build writes a line only for a row that is a rule, so a half-typed row
 * never reaches the host, where its pieces could read as another rule (`/el/about /el` with an empty new path
 * is, to the parser, the rule from `/el/about` to `/el`).
 */
export function redirectRule(row: { from?: unknown; to?: unknown }): { from: string; to: string } | null {
  const from = redirectPath(row.from);
  const to = redirectPath(row.to);
  return from === "" || to === "" || /\s/.test(from) || /\s/.test(to) ? null : { from, to };
}

/**
 * Whether the host drops a rule for its new path: `to` (as `redirectPath` reads it) is neither a path of the
 * site (a leading `/`) nor an `https://` address. Cloudflare's `_redirects` parser (wrangler's `validateUrl`)
 * skips such a line with a warning only its own log shows — `el/contact`, `www.example.com`, `http://…` — so
 * the redirect silently does nothing. An old path without its slash is another matter: the host adds it.
 */
export function redirectTargetRefused(to: string): boolean {
  return !to.startsWith("/") && !/^https:\/\/+[^/]/.test(to);
}

/** The bare address of the site: the one path a visitor can type without a language. */
export const ROOT_PATH = "/";

/**
 * The `_redirects` line that answers the bare address with a redirect to the default language's home (plan 40
 * A15). The host runs it before it serves any file, so the visitor never loads the page `src/app/(root-redirect)/page.tsx` and its
 * scripts; that page stays as the fallback for a host that ignores `_redirects`. A temporary redirect (302): where
 * the bare address leads is the site's choice and may change. `scripts/emit-redirects.mjs` writes it first.
 */
export function rootRedirectLine(defaultLocale: string): string {
  return `${ROOT_PATH} /${defaultLocale} 302`;
}

/**
 * The `_redirects` lines that send the other spellings of an address to the clean one with a PERMANENT redirect
 * (308, audit SITE-012): `/el/about/` and `/el/about.html` to `/el/about`, `/el/index.html` to `/el`, `/index.html`
 * to the bare address. The host runs `_redirects` before it looks for a file; its own file lookup answers the same
 * addresses with a temporary 307, which tells search engines the old address may come back. `scripts/emit-redirects.mjs`
 * writes them last: the host applies the first rule that matches, so a site's own row for such an address wins, and
 * past the host's limit of rules with `*` these are the ones dropped (the 307 then stays). `/index.html` comes before
 * `/*.html`, which would send it to a page called «index». Never under `/api/`: those paths reach the Worker first.
 */
export const CLEAN_ADDRESS_REDIRECT_LINES: readonly string[] = [
  "/index.html / 308",
  "/*/index.html /:splat 308",
  "/*.html /:splat 308",
  "/*/ /:splat 308",
];

/** The first path segments no page address starts with: the editor, the site's files and the Worker's API. */
const NON_PAGE_FIRST_SEGMENTS: ReadonlySet<string> = new Set(["admin", "_next", "api"]);

/**
 * The `_redirects` lines that send a page's address WITHOUT its language to the default language's page with a
 * PERMANENT redirect (SEO-22): `/services/rezum` → `/el/services/rezum`, `/contact` → `/el/contact`. A link typed or
 * shared without the language otherwise lands on a 404. One line per live page of the default language (`liveSitePaths`:
 * the enabled pages and the service pages; the home page is the bare address `/`, which has its own rule); the other
 * languages have no short address, since the default is where a language-less address leads. `siteFroms` are the old
 * paths of the site's own rows: one of them is left out here, its own row answers it (the host applies the first
 * matching line, and the site's rows are written first). `scripts/emit-redirects.mjs` writes these after the site's
 * rows and before the clean-address lines. With the blog on (`blog.enabled`) the blog's index and everything under it
 * get the same two lines (`/blog`, `/blog/*`, AUD-06-b-003): the blog's routes are no `pages[]` entry, so the walk above misses
 * them; a site row for `/blog` or `/blog/*` is left alone as well.
 */
export function localeLessRedirectLines(doc: RedirectSource, defaultLocale: string, siteFroms: Iterable<string>): string[] {
  const own = new Set(siteFroms);
  const prefix = `/${defaultLocale}`;
  const lines: string[] = [];
  for (const path of liveSitePaths(doc, [defaultLocale])) {
    const shortPath = path.slice(prefix.length);
    if (shortPath === "" || own.has(shortPath)) continue;
    const firstSegment = shortPath.split("/")[1];
    if (NON_PAGE_FIRST_SEGMENTS.has(firstSegment)) continue;
    // A slug equal to a language code (`/en`) is that language's own home: `/en /el/en 301` would send it away.
    if (SITE_LOCALES.includes(firstSegment)) continue;
    // White space would split the line into other words, and `*` / `:` are the host's patterns, not a page's name.
    if (/[\s*:]/.test(shortPath)) continue;
    lines.push(`${shortPath} ${path} 301`);
  }
  if (doc.blog?.enabled === true) {
    if (!own.has(BLOG_BASE_PATH)) lines.push(`${BLOG_BASE_PATH} ${prefix}${BLOG_BASE_PATH} 301`);
    if (!own.has(`${BLOG_BASE_PATH}/*`)) lines.push(`${BLOG_BASE_PATH}/* ${prefix}${BLOG_BASE_PATH}/:splat 301`);
  }
  return lines;
}

/**
 * Whether a row is a complete rule for the bare address itself. Then the row answers it, and the automatic
 * line (`rootRedirectLine`) is left out: a second rule for the same path would never apply.
 */
export function redirectsRoot(row: { from?: unknown; to?: unknown }): boolean {
  return redirectRule(row)?.from === ROOT_PATH;
}

/**
 * The editor's own addresses (`src/app/admin/`, in every export). A redirect over one would lock the owner out
 * of the editor — the one place the row could be taken back from — so it is refused like one over a live page.
 */
export const EDITOR_PATHS: readonly string[] = ["/admin", "/admin/preview"];

/**
 * The folder every page's scripts, styles and fonts are served from (Next's build output, in every export) —
 * the editor's included. The host runs the redirects before it looks for a file, so a rule over it (`/_next/*`)
 * passes every page check and still leaves the site, and the editor, without their files.
 */
export const SITE_FILES_PATH = "/_next/";

/** One file of each kind under `SITE_FILES_PATH`, for a pattern that reaches into the folder from outside it (`/_*`, `/:a/static/*`). */
const SITE_FILE_PROBES: readonly string[] = ["/_next/static/chunks/main.js", "/_next/static/css/main.css", "/_next/static/media/font.woff2"];

/** A rule's `from` as the host reads it: `*` is anything, `:name` one or more characters of one path segment. */
type PatternToken = { text: string } | "segment" | "any";

const PLACEHOLDER = /:[A-Za-z]\w*/g;

/**
 * A rule's `from` as its path and the pattern that spells, or `null` for one the host refuses (a full
 * `https://` address): a path without its leading slash gets one, a query or fragment is dropped and `.`/`..`
 * segments are resolved (`new URL(...).pathname`), as Cloudflare's `_redirects` parser does; then `*` stands
 * for anything and `:name` for one path segment, and everything else is literal (its asset worker).
 */
function rulePattern(from: string): { pathname: string; tokens: PatternToken[] } | null {
  if (/^https:\/\//.test(from)) return null;
  let pathname: string;
  try {
    pathname = new URL(`//${from.startsWith("/") ? from : `/${from}`}`, "relative://").pathname;
  } catch {
    return null;
  }
  const tokens: PatternToken[] = [];
  pathname.split("*").forEach((part, index) => {
    if (index > 0) tokens.push("any");
    part.split(PLACEHOLDER).forEach((text, piece) => {
      if (piece > 0) tokens.push("segment");
      if (text !== "") tokens.push({ text });
    });
  });
  return { pathname, tokens };
}

/** The positions after a `*`: from the first reached position on, every one is reachable. */
function afterAny(reached: readonly boolean[], next: boolean[]): void {
  let open = false;
  for (let i = 0; i < reached.length; i += 1) {
    open ||= reached[i];
    next[i] = open;
  }
}

/** The positions after a `:name`: one character or more, none of them a slash, in a run that started at a reached position and is unbroken. */
function afterSegment(reached: readonly boolean[], path: string, next: boolean[]): void {
  let run = false;
  for (let i = 0; i < path.length; i += 1) {
    run = (run || reached[i]) && path[i] !== "/";
    next[i + 1] = run;
  }
}

/** The positions after a literal `text`: each reached position that `path` continues with it. */
function afterText(reached: readonly boolean[], path: string, text: string, next: boolean[]): void {
  for (let i = 0; i + text.length <= path.length; i += 1) {
    if (reached[i] && path.startsWith(text, i)) next[i + text.length] = true;
  }
}

/**
 * Whether `path` is one the pattern takes. No regular expression: a `from` is stored content of any shape, and
 * a backtracking one made from it (`.*` per `*`) took seconds, then minutes, on a path with a handful of `*` that
 * matched nothing — on every render of the editor, and in the build. Here each token moves the set of positions
 * of `path` reached so far, once, left to right: the time is the pattern's length times the path's, whatever
 * the pattern holds.
 *
 * A pattern is judged as what it spells, however many `*` it has. (Cloudflare applies a rule with one `*` and
 * distinct `:name`s only and drops any other — `redirectPatternProblem` says so under the list — but a rule
 * over a live page is refused without leaning on that.)
 */
function patternTakes(tokens: readonly PatternToken[], path: string): boolean {
  const length = path.length;
  // reached[i]: the tokens so far can end right before `path[i]`.
  let reached = new Array<boolean>(length + 1).fill(false);
  reached[0] = true;
  for (const token of tokens) {
    const next = new Array<boolean>(length + 1).fill(false);
    if (token === "any") afterAny(reached, next);
    else if (token === "segment") afterSegment(reached, path, next);
    else afterText(reached, path, token.text, next);
    if (!next.includes(true)) return false;
    reached = next;
  }
  return reached[length];
}

/**
 * Why the host does not apply a rule with this `from`, or `null`: Cloudflare names every `*` of a rule `splat`
 * and every `:name` by its name, and drops a rule that uses one name twice — so a path takes one `*` at most,
 * and each `:name` once. The redirects list says it (`redirectWarnings`); it is no collision by itself.
 */
export function redirectPatternProblem(from: string): "stars" | "names" | null {
  const path = redirectPath(from);
  if (path.split("*").length > 2) return "stars";
  const names = path.match(PLACEHOLDER) ?? [];
  return new Set(names).size < names.length ? "names" : null;
}

/**
 * What the host reads of `_redirects` (Cloudflare's Workers static assets): at most 2,000 rules without `*` or
 * `:name`, at most 100 with one, each line at most 1,000 characters. A rule past a limit is dropped, with a warning
 * only the host's own log shows, so the redirect silently does nothing (plan 40 A22). The schema does not cap the
 * list — a document valid today must stay valid — so the editor's list, the build log and the publish check say it
 * (`redirectLimits`).
 */
export const MAX_STATIC_REDIRECTS = 2000;
export const MAX_DYNAMIC_REDIRECTS = 100;
export const MAX_REDIRECT_LINE_LENGTH = 1000;

/** What a line holds besides the two paths: the two spaces and the three-digit status (`301`, `302`). */
const LINE_EXTRA_LENGTH = 5;

/** Why the host drops a row: past a count limit, a line too long, or a path of a shape it does not apply. */
type IgnoredWhy = "static-limit" | "dynamic-limit" | "too-long" | "stars" | "names";

interface IgnoredRedirect {
  /** The row's position in `redirects`. */
  index: number;
  why: IgnoredWhy;
}

interface RedirectLimits {
  /** The rules without `*` or `:name` the file holds, the automatic rule for `/` (`rootRedirectLine`) included. */
  staticCount: number;
  /** The rules with `*` or `:name`. */
  dynamicCount: number;
  /** The rows the host drops, in row order. A row that is no rule (`redirectRule`) is not among them: the build leaves it out. */
  ignored: IgnoredRedirect[];
}

/** Whether the old path has a `*` or a `:name`: the host counts such a rule apart from the plain ones. */
function isDynamicPath(from: string): boolean {
  return from.includes("*") || /:[A-Za-z]/.test(from);
}

/**
 * The rules of the document counted the way the host counts them, in row order: a row whose line is too long, or
 * whose path has two `*` or one `:name` twice, is dropped and counts for nothing; each other rule counts as plain or
 * with a pattern, and one past the limit of its kind is dropped. The automatic rule for `/` is the first plain one
 * unless a row of the site answers `/` itself (`redirectsRoot`).
 */
export function redirectLimits(doc: RedirectSource): RedirectLimits {
  const rows = doc.redirects ?? [];
  let staticCount = rows.some(redirectsRoot) ? 0 : 1;
  let dynamicCount = 0;
  const ignored: IgnoredRedirect[] = [];
  rows.forEach((row, index) => {
    const rule = redirectRule(row);
    if (!rule) return;
    if (rule.from.length + rule.to.length + LINE_EXTRA_LENGTH > MAX_REDIRECT_LINE_LENGTH) {
      ignored.push({ index, why: "too-long" });
      return;
    }
    const pattern = redirectPatternProblem(rule.from);
    if (pattern) {
      ignored.push({ index, why: pattern });
      return;
    }
    if (isDynamicPath(rule.from)) {
      dynamicCount += 1;
      if (dynamicCount > MAX_DYNAMIC_REDIRECTS) ignored.push({ index, why: "dynamic-limit" });
      return;
    }
    staticCount += 1;
    if (staticCount > MAX_STATIC_REDIRECTS) ignored.push({ index, why: "static-limit" });
  });
  return { staticCount, dynamicCount, ignored };
}

/** One redirect the build refuses: the row, and the first address of the site its rule would take over. */
interface RedirectCollision {
  /** The row's position in `redirects`. */
  index: number;
  from: string;
  to: string;
  /** What it takes over: a live page, the editor, or the folder of the site's own files (`SITE_FILES_PATH`). */
  over: "page" | "editor" | "files";
  /** That address. It equals `from` for a plain rule; a rule with `*` or `:name` in it covers more than it. */
  path: string;
}

/**
 * The redirects the build refuses, in list order: the rules (`redirectRule`) that take a live page's address,
 * the editor's, or the site's own files (`patternTakes`) — `/el/about` itself, and as much a catch-all such as
 * `/*` or `/el/*`, or `/_next/*`.
 */
export function redirectCollisions(doc: RedirectSource, locales: readonly string[] = SITE_LOCALES): RedirectCollision[] {
  const redirects = doc.redirects ?? [];
  if (redirects.length === 0) return [];
  const live = [...liveSitePaths(doc, locales)];
  return redirects.flatMap((row, index): RedirectCollision[] => {
    const rule = redirectRule(row);
    const pattern = rule ? rulePattern(rule.from) : null;
    if (!rule || !pattern) return [];
    const takes = (path: string) => patternTakes(pattern.tokens, path);
    const page = live.find(takes);
    if (page !== undefined) return [{ index, ...rule, over: "page", path: page }];
    const editor = EDITOR_PATHS.find(takes);
    if (editor !== undefined) return [{ index, ...rule, over: "editor", path: editor }];
    // A path inside the folder (`/_next` itself included), or a pattern from outside it that reaches a file there.
    const files = `${pattern.pathname}/`.startsWith(SITE_FILES_PATH) || SITE_FILE_PROBES.some(takes);
    return files ? [{ index, ...rule, over: "files", path: SITE_FILES_PATH }] : [];
  });
}

/** Whether the collision is the plain case: a rule whose own path is the page's address. */
const startsAtPage = (collision: RedirectCollision) => collision.over === "page" && collision.from === collision.path;

/**
 * Why the document cannot be published as it stands, or `null`: one Greek sentence naming the first redirect
 * that takes over a live page or the editor (and how many there are), with the way out. It blocks Publish
 * only — a draft or a local save is never refused for it, since a half-made change (a page about to be
 * switched off, a row still being typed) is a normal state of a draft.
 */
export function redirectProblem(doc: RedirectSource): string | null {
  const collisions = redirectCollisions(doc);
  if (collisions.length === 0) return null;
  const [one] = collisions;
  const from = one.from;
  if (collisions.length > 1) {
    return collisions.every(startsAtPage)
      ? ui("{count} ανακατευθύνσεις ξεκινούν από διευθύνσεις σελίδων που λειτουργούν (η πρώτη από «{from}»). Αλλάξτε τις παλιές διαδρομές τους ή απενεργοποιήστε τις σελίδες.", { count: collisions.length, from })
      : ui("{count} ανακατευθύνσεις καλύπτουν διευθύνσεις που λειτουργούν, σελίδων του ιστότοπου ή του επεξεργαστή (η πρώτη από «{from}»). Αλλάξτε τις παλιές διαδρομές τους.", { count: collisions.length, from });
  }
  if (startsAtPage(one)) {
    return ui("Η ανακατεύθυνση από «{from}» ξεκινά από διεύθυνση σελίδας που λειτουργεί. Αλλάξτε την παλιά διαδρομή της ή απενεργοποιήστε τη σελίδα.", { from });
  }
  if (one.over === "files") {
    return ui("Η ανακατεύθυνση από «{from}» καλύπτει τα αρχεία του ίδιου του ιστότοπου (φάκελος «{path}»): αν δημοσιευτεί, οι σελίδες και ο επεξεργαστής δεν θα λειτουργούν. Αλλάξτε την παλιά διαδρομή της.", { from, path: one.path });
  }
  return one.over === "editor"
    ? ui("Η ανακατεύθυνση από «{from}» καλύπτει τη διεύθυνση του επεξεργαστή («{path}»): αν δημοσιευτεί, ο επεξεργαστής δεν θα ανοίγει. Αλλάξτε την παλιά διαδρομή της.", { from, path: one.path })
    : ui("Η ανακατεύθυνση από «{from}» καλύπτει και διευθύνσεις σελίδων που λειτουργούν, όπως την «{path}». Αλλάξτε την παλιά διαδρομή της.", { from, path: one.path });
}

/**
 * The sentences under the redirects list about what the host drops for its size (plan 40 A22): one for each count
 * limit that is passed, naming the first row it drops and how many follow, and one for each row whose line is too
 * long. Never a block of the edit, the save or the publish: the redirect only does nothing. The `*` and `:name`
 * problems of one path have their own per-row sentences (`redirectWarnings`).
 */
export function redirectLimitWarnings(doc: RedirectSource): string[] {
  const { ignored } = redirectLimits(doc);
  const rowsOf = (why: IgnoredWhy) => ignored.filter((row) => row.why === why);
  const warnings: string[] = [];
  const plain = rowsOf("static-limit");
  if (plain.length > 0) {
    warnings.push(
      ui("Οι ανακατευθύνσεις χωρίς «*» ή «:όνομα» ξεπερνούν το όριο του διακομιστή ({max}, μαζί με μία που προστίθεται μόνη της για την αρχική διεύθυνση). Από την ανακατεύθυνση {first} και μετά ({dropped}) δεν θα λειτουργήσουν· διαγράψτε ή ενώστε μερικές.", {
        max: MAX_STATIC_REDIRECTS,
        first: plain[0].index + 1,
        dropped: plain.length,
      }),
    );
  }
  const patterned = rowsOf("dynamic-limit");
  if (patterned.length > 0) {
    warnings.push(
      ui("Οι ανακατευθύνσεις με «*» ή «:όνομα» ξεπερνούν το όριο του διακομιστή ({max}). Από την ανακατεύθυνση {first} και μετά ({dropped}) δεν θα λειτουργήσουν· αντικαταστήστε μερικές με απλές διαδρομές.", {
        max: MAX_DYNAMIC_REDIRECTS,
        first: patterned[0].index + 1,
        dropped: patterned.length,
      }),
    );
  }
  for (const row of rowsOf("too-long")) {
    warnings.push(ui("Ανακατεύθυνση {number}: οι δύο διαδρομές μαζί ξεπερνούν τους {max} χαρακτήρες και ο διακομιστής την αγνοεί — κοντύνετέ τες.", { number: row.index + 1, max: MAX_REDIRECT_LINE_LENGTH }));
  }
  return warnings;
}

/** Why the host drops a row, in a few words, for the publish check's list. */
export function ignoredRedirectReason(why: IgnoredWhy): string {
  if (why === "static-limit") return ui("πάνω από το όριο των απλών ανακατευθύνσεων");
  if (why === "dynamic-limit") return ui("πάνω από το όριο των ανακατευθύνσεων με «*» ή «:όνομα»");
  if (why === "too-long") return ui("πολύ μεγάλες διαδρομές");
  return why === "stars" ? ui("περισσότερα από ένα «*»") : ui("το ίδιο «:όνομα» δύο φορές");
}
