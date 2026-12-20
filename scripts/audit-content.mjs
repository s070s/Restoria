/**
 * Content-quality report for content/content.json.
 *
 * Counts the gaps that are individually invisible — a photoless service page
 * just shows its pictogram, a missing media file just a placeholder — but
 * that a client notices in aggregate the week after handover. Surfacing them
 * as one number per gap is the point.
 *
 * Reports; never fails. What counts as "too many photoless services" is a
 * per-client judgement, not something a build should decide, so this stays a
 * visible number in the CI log rather than a gate. Run it before handover.
 *
 *   npm run audit-content
 *   npx tsx scripts/audit-content.mjs [<repo-root>]   (the tests use the root argument)
 *
 * Runs through tsx, not bare node (since p15-18), so the whole-document
 * missing-media row below can import `src/lib/media-refs.ts` — the one
 * definition of "referenced media path" `/admin`'s warning banner and the
 * build's placeholder job (`optimize-media.mjs`) also use — instead of
 * keeping a third, drifting copy of that walk here.
 *
 * Also reports the in-scope copy that is empty (engine-doctor-parity spec
 * §2.6): the footer blurb, the 404 message, the navigation labels of the pages
 * the site serves, and the hero buttons. An empty field omits its element and
 * nothing falls back to messages-file text, so a blank one is a gap a visitor
 * sees — but it can also be deliberate (a hero with no buttons), which is why
 * this too only reports.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveSectionEntry } from "../src/lib/content-resolve.ts";
import { collectMediaRefs } from "../src/lib/media-refs.ts";
import { isPlaceholderMobile, parseMobile } from "../src/lib/messengers.ts";
import { resolvedPages, routablePages } from "../src/lib/page-rules.ts";
import { parseContent } from "../src/lib/schema.ts";
import { SECTION_TYPE_SET } from "../src/lib/section-types.ts";

// An optional first argument overrides the repo root (the tests run this script against a temp directory).
const root = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const content = JSON.parse(
  fs.readFileSync(path.join(root, "content", "content.json"), "utf8"),
);

/**
 * Whether a `content/media/...` path has a file behind it.
 *
 * Checks `content/media/` directly (p16-01: the real, committed files, and
 * the schema's own source of truth) rather than `public/media/` — that
 * directory is only a build-time mirror (`scripts/optimize-media.mjs`'s
 * `prebuild` step), so it may not exist at all when this report runs
 * without a preceding build, which would read as every photo missing. A
 * path with nothing behind it is the gap this report exists for: it is
 * invisible in every other gate, because a broken <img> is a build success
 * and a 404 the owner never sees in their own cache.
 */
const MEDIA_PREFIX = "content/media/";
const photoResolves = (photo) => {
  if (typeof photo !== "string" || photo.length === 0) return true;
  if (!photo.startsWith(MEDIA_PREFIX)) return true;
  return fs.existsSync(path.join(root, photo));
};

const rows = [];
const note = (label, count, of, detail) =>
  rows.push({ label, count, of, detail });

/* ---- gallery photos ---- */
const photos = (content.pages ?? []).flatMap((page) =>
  (page.sections ?? []).flatMap((s) => s.props?.photos ?? s.photos ?? []),
);
if (photos.length > 0) {
  const noCaption = photos.filter((p) => !p.caption);
  const brokenGallery = photos.filter((p) => !photoResolves(p.photo));
  note("gallery photos, total", photos.length);
  note("gallery photos whose file is missing", brokenGallery.length, photos.length,
    brokenGallery.map((p) => p.photo));
  note("gallery photos with no caption", noCaption.length, photos.length);
}

/* ---- doctor: service pages (plan 33) ----
   Every `practice.services[]` entry is its own page (`/services/<slug>`), `services` page or not. Both gaps below are
   legal — a photo-less page shows the pictogram panel, a text-less one only its description — but a wall of identical
   thin pages is what a client notices the week after handover, so they are counted, never blocked. A bad or duplicate
   slug cannot reach this report: the schema refuses it when the document is parsed (`ServiceSlug`,
   `uniqueSlugs("service")`). A photo that is set but whose file is missing is already counted by the whole-document
   row below (`image` is a media reference). */
const services = content.practice?.services ?? [];
if (services.length > 0) {
  const noPhoto = services.filter((s) => !s.image);
  const noBody = services.filter((s) => !String(s.body?.el ?? "").trim());
  note("services with no photo (their page shows the pictogram panel)", noPhoto.length, services.length,
    noPhoto.map((s) => s.slug));
  note("services with no text of their own (their page shows only the description)", noBody.length, services.length,
    noBody.map((s) => s.slug));
}

/* ---- every media reference, any field (plan 15 §3.9) ----
   The rows above only cover gallery photos and service photos. This one
   walks the whole document — logo, ogImage, block props, freeform elements,
   fonts — with the same definition the build uses to decide which paths
   get an "Η εικόνα λείπει" placeholder. A non-zero count is exactly the
   set of placeholders the next build will ship (a restore of an older
   version can put one here legitimately, which is why this is a report,
   not a gate). */
const missingAnywhere = collectMediaRefs(content).filter((ref) => !photoResolves(ref));
note("referenced media files missing from content/media/ (any field — build ships a placeholder)",
  missingAnywhere.length, undefined, missingAnywhere);

/* ---- in-scope copy that is empty (spec §2.6) ----
   Chrome and section wording is content now, and an empty field omits its
   element instead of falling back to template text. "Empty" is no Greek
   text: an English text with no Greek one still leaves the Greek pages blank
   (the reverse falls back to Greek, so a missing English text is not empty).
   Reads the parsed document so the schema's defaults and `$ref` blocks apply;
   a document that does not validate skips the group, the build says why. */
const noText = (pair) => !String(pair?.el ?? "").trim();
try {
  let parsed = null;
  try {
    parsed = parseContent(content);
  } catch {
    // Reported by the row below; `npm test` and the build print the reason.
  }
  if (!parsed) {
    note("empty-copy checks skipped: content.json does not validate", 1);
  } else {
    note("site.footer.blurb is empty (the footer prints no blurb)", noText(parsed.site.footer.blurb) ? 1 : 0, 1);

    const emptyNotFound = ["title", "body"]
      .filter((field) => noText(parsed.site.notFound[field]))
      .map((field) => `site.notFound.${field}`);
    note("site.notFound fields empty (the 404 pages print their built-in wording instead)",
      emptyNotFound.length, 2, emptyNotFound);

    const servedSlugs = new Set(routablePages(resolvedPages(parsed), SECTION_TYPE_SET).map((page) => page.slug));
    const withNav = parsed.pages.filter((page) => servedSlugs.has(page.slug) && page.nav);
    const unlabelled = withNav.filter((page) => noText(page.nav.label));
    note("routable pages whose nav entry has no label (the link is omitted)",
      unlabelled.length, withNav.length, unlabelled.map((page) => page.slug));

    const heroes = parsed.pages
      .filter((page) => servedSlugs.has(page.slug))
      .flatMap((page) => page.sections.map((entry) => resolveSectionEntry(parsed, entry)))
      .filter((section) => section?.type === "hero");
    if (heroes.length > 0) {
      // A button needs both its text and its link; either missing draws nothing.
      const drawn = (cta) => Boolean(cta) && typeof cta === "object" && !noText(cta.label) && String(cta.href ?? "").trim() !== "";
      note("hero sections with no primary button (primaryCta needs a label and a link)",
        heroes.filter((hero) => !drawn(hero.props.primaryCta)).length, heroes.length);
      note("hero sections with no secondary button (secondaryCta needs a label and a link)",
        heroes.filter((hero) => !drawn(hero.props.secondaryCta)).length, heroes.length);
    }
  }
} catch (error) {
  note(`empty-copy checks could not run: ${error instanceof Error ? error.message : String(error)}`, 1);
}

/* ---- menu groups (site.header.groups) ----
   A group has no page of its own: when every page filed under it is disabled (and it has no generated
   children) the menu silently drops it, and the schema refuses a `nav.group` that names no group. Both
   are worth a number here (raw JSON, like every row above: "enabled" is the closest thing to "routable"
   this script can see). */
const menuGroups = content.site?.header?.groups ?? [];
const groupedPages = (content.pages ?? []).filter((page) => page.nav?.group);
if (menuGroups.length > 0 || groupedPages.length > 0) {
  const knownGroups = new Set(menuGroups.map((group) => group.key));
  // A group with a `source` gets generated children this script cannot see, so it is never reported as empty.
  const hiddenGroups = menuGroups.filter(
    (group) => !group.source && !groupedPages.some((page) => page.nav.group === group.key && page.enabled !== false),
  );
  const strayPages = groupedPages.filter((page) => !knownGroups.has(page.nav.group));
  note("menu groups with no enabled page and no source (the menu hides them)", hiddenGroups.length, menuGroups.length,
    hiddenGroups.map((group) => group.key));
  note("pages whose nav.group names no menu group (the schema refuses this document)", strayPages.length,
    groupedPages.length, strayPages.map((page) => page.slug));
}

/* ---- contact.mobile: the number behind the WhatsApp / Viber buttons (plan 33) ----
   Rows appear only when a mobile is set, so a site without one prints exactly what it did before.
   The number itself is never printed (this log is shared, and it is personal data). */
if (content.contact?.mobile != null && content.contact.mobile !== "") {
  note("contact.mobile is not a usable chat number (no WhatsApp/Viber buttons show)",
    parseMobile(content.contact.mobile) ? 0 : 1, 1, ["contact.mobile"]);
  note("contact.mobile is the reserved PLACEHOLDER number (replace it before go-live)",
    isPlaceholderMobile(content.contact.mobile) ? 1 : 0, 1, ["contact.mobile"]);
}

/* ---- report ---- */
const width = Math.max(...rows.map((r) => r.label.length));
console.log("\nContent quality — content/content.json\n");
for (const { label, count, of, detail } of rows) {
  const share = of ? ` / ${of}` : "";
  console.log(`  ${label.padEnd(width)}  ${String(count).padStart(4)}${share}`);
  if (count > 0 && detail?.length) {
    const shown = detail.slice(0, 12).join(", ");
    const more = detail.length > 12 ? `, +${detail.length - 12} more` : "";
    console.log(`  ${" ".repeat(width)}  ${shown}${more}`);
  }
}
console.log(
  "\n  Reported, not enforced — decide per client what is acceptable before handover.\n",
);
