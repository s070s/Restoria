/**
 * The checks run before every publish (plan 35, DESIGN §3 «Publish», work package WP5). Pure: the caller reads
 * the site's files and passes them in; nothing here touches the disk or the network.
 *
 * Blocking problems stop the publish (`site-checks.ts` turns the report into lines, and «Δημοσίευση» and the first
 * push of «Πρώτη δημοσίευση…» refuse with `checks_failed`, HTTP 422, naming them) and the online site stays as it was.
 * Which check blocks is decided in one place, `CHECK_SEVERITY` (plan 62): only what makes the build fail or puts the
 * example's made-up facts on a live site —
 * - the document does not parse, or parsing would drop keys this engine does not know;
 * - a heading or body font the site's build cannot load: not a Google family, a weight it does not have, a custom
 *   file outside `content/media/fonts/` or missing (`fontProblems`, the check the «Στυλ» panel shows; its other
 *   findings — no Greek letters, an unusable fallback, a text style weight its font does not load (A24) — are
 *   warnings), or a font the engine carries (Unageo) that the site's older engine does not have yet (plan 40 F8);
 * - media the document names but the site folder does not hold;
 * - `REPLACE-AT-PROVISIONING` (in the content or in the site's `wrangler.jsonc`), the example doctor's name (in its
 *   other Greek cases too), phone, e-mail, address or links (every web address of the example), its rating, featured
 *   reviews and unchanged services (`example-samples.ts`), the reserved demo mobile number, and `sample: true`
 *   entries on an indexable site (the build itself refuses those);
 * - for a site made from a client file only (`handoff.fromPreset`), what it still holds of the example's other parts
 *   and prose (`example_leftovers`, `client-leftovers.ts`): the specialty's claims under the client's name, the
 *   placeholder legal sentences, the example's photos, a services list left empty;
 * - a home page with no visible section (`home_empty`): it is not served, and the Cloudflare build fails with «Built,
 *   but not routable»;
 * - a test publish of an indexable site (`test_indexable`);
 * - English that a machine wrote and nobody has checked yet (`translation_review`, UXF3-A): the editor holds its
 *   «Δημοσίευση» for it too, so both say the same.
 *
 * Everything else is a warning, shown above the publish steps with «Μετάβαση» where a field can be opened, and the
 * publish goes ahead: colour contrast below WCAG AA (the same rules as the «Στυλ» panel, `validateThemeContrast`),
 * also of a colour a «Σύνθεση» part keeps (`treeContrastProblems`, sale audit D5); the starter's «Γράψτε εδώ…» copy,
 * in Greek or in English (a missing English text is never a stop: the
 * English page shows the Greek one, `L`); a page without its own Greek SEO title or description (the site writes one
 * at build time from the name, specialty and city, `defaultSeoDescription`); a newsletter form shown while the Brevo
 * list, the confirmation template or the domain is missing (`newsletterSetupGaps`, plan 39); an indexable site with no
 * domain of its own, a site with its own domain that is still hidden from search engines (plan 40 A21), a newsletter
 * form with Brevo set but no Turnstile site key (plan 45, B-09), redirects the host drops for their number, length or
 * pattern (plan 40 A22), the gaps `scripts/audit-content.mjs` counts (services with no photo or text, empty footer and
 * 404 copy, menu entries with no label), a service page with some text of its own but under `SERVICE_PAGE_MIN_WORDS`
 * words (plan 36 WP3), a «Σύνθεση» with an unfinished part, which the site leaves out (`unfinishedPart`, sale audit
 * D1), a search title that is over 60 characters once the site name is added (`longSeoTitles`, sale audit C3), and a
 * video with no caption file in a language the site shows (sale audit C5).
 * An unusable mobile number never reaches them: the schema refuses it.
 *
 * «Δοκιμαστική δημοσίευση» (`test`): every finding says whether it is about the client's own data
 * (`clientData`, from `CLIENT_DATA_CHECKS`); in a test publish the blocking ones are warnings, and every other
 * blocking one — the site's integrity — still blocks. A test publish is also refused while the site is indexable (`test_indexable`),
 * and its plan lists the services that get a test image (`test_images`, `test-images.ts`).
 */
import { routing } from "@/i18n/routing";
import { mediaCountSentence } from "@/lib/publish-status";
import { validateThemeContrast } from "@/lib/contrast";
import { PART_SPECS } from "@/lib/field-specs/parts";
import { mapDocumentTrees } from "@/lib/parts/components";
import { unfinishedPart } from "@/lib/parts/editor-checks";
import { treeContrastProblems } from "@/lib/parts/role-contrast";
import type { Part } from "@/lib/parts/schema";
import { findPart, treeRows } from "@/lib/parts/tree-edit";
import { findDroppedKeys } from "@/lib/dropped-keys";
import { FREE_IMAGE_ZOOM_EFFECT, FREE_IMAGE_ZOOM_TARGET } from "@/lib/animation/checks";
import { freeFrameUses, plainFrameUses } from "@/lib/image-frame";
import { animationSpots } from "./animation-checks";
import { mapVideoCaptions, mapVideoSources } from "@/lib/intro-video";
import { isMediaFilePath } from "@/lib/safe-urls";
import { longSeoTitles } from "@/lib/seo-title-check";
import { SEO_TITLE_MAX } from "@/lib/seo-lengths";
import { siteLocales } from "@/lib/site-locales";
import { TEXT_STYLE_NAMES } from "@/lib/editor-style";
import { fontProblems, textStyleWeightProblem } from "@/lib/font-check";
import { FONT_ROLES, googleFamilyName } from "@/lib/fonts-codegen";
import { googleFamilyInfo } from "@/lib/google-fonts";
import { findMissingMediaRefs } from "@/lib/media-refs";
import { isPlaceholderMobile } from "@/lib/messengers";
import { isFormPlaced } from "@/lib/form-placed";
import { deliveryLacksTurnstile, FORMS_NO_TURNSTILE_SENTENCE } from "@/lib/forms-turnstile";
import { isBrevoId, isNewsletterShown, newsletterCheckSentence, newsletterSetupGaps } from "@/lib/newsletter-setup";
import { unconfirmedTurnstileHosts, type TurnstileHosts } from "../lib/turnstile-hosts";
import { pickServerUrl } from "@/lib/build-variables";
import { pageLabel } from "@/lib/page-labels";
import { resolvedPages, routablePages } from "@/lib/page-rules";
import { createReaders } from "@/lib/readers";
import { ignoredRedirectReason, redirectLimits } from "@/lib/redirect-check";
import { contentIssuePath, parseContent, type Content } from "@/lib/schema";
import { resolveSectionBackground, resolveTintAmount } from "@/lib/section-look";
import { isHiddenSectionField } from "@/lib/section-field-visibility";
import { SECTION_TYPE_SET } from "@/lib/section-types";
import { resolveShareImage } from "@/lib/share-image";
import { countWords, SERVICE_PAGE_MIN_WORDS } from "@/lib/service-pages";
import { isEnglishStarterCopy, isGreekStarterCopy, matchKey } from "@/lib/starter-copy";
import { isTextPair, pairKey, pendingReviews, translationReviewProblem } from "@/lib/translation-review";
import { siteLeftovers } from "../lib/client-leftovers";
import { practiceGenitive } from "../lib/example-identity";
import { greekNameForms, surnameOf } from "../lib/greek-name-forms";
import { isRecord } from "../lib/is-record";
import { DROPPED_KEYS_IGNORE } from "../lib/site-seeds";
import { UNPROVISIONED_PLACEHOLDER } from "@/lib/site-repo-paths";
import { exampleSampleMarkers, exampleSamplePaths, splitStockBackgroundPaths } from "./example-samples";
import { fieldPlaceLinks, placeOfDottedPath, type FieldLink, type PathPart } from "./field-places";
import { withoutRetiredSettings } from "./retired-settings";
import { fillTestImages, testImagesSentence } from "./test-images";
import { parseJsonc } from "./wrangler-compare";
import { ui } from "@/lib/ui-text";

/** What the checks read. The caller gathers it from the site folder and its `site.json`. */
export interface PrePublishInput {
  /** The raw `content/content.json`, as `JSON.parse` returned it. */
  readonly content: unknown;
  /** Every `content/media/…` file the site folder holds (`MEDIA_REF_PREFIX` form). */
  readonly mediaPaths: Iterable<string>;
  /** The engine's example documents (`content/examples/*.content.json`), whose details must not ship. */
  readonly examples: readonly unknown[];
  /** The site repository's `wrangler.jsonc` text, or `null` before it exists. */
  readonly wranglerConfig: string | null;
  /** `deploy.domain`: the site's own domain, or `null` while it is served on workers.dev only. */
  readonly domain: string | null;
  /**
   * The Turnstile hostnames the site needs (its workers.dev address and its domain) and the ones the Owner confirmed in the
   * handover guide (`deploy.turnstileHosts`). Absent when the caller does not know (no `turnstile_not_confirmed` then).
   */
  readonly turnstileHosts?: TurnstileHosts;
  /**
   * The address the editor's build trigger gives the site's build (`RESTORIA_PUBLIC_ORIGIN`, `sitePublicOrigin`): the
   * pages name it over «Τομέας». Absent for an attached site, whose trigger was made elsewhere, so there the field alone
   * decides (`canonical_host_mismatch`).
   */
  readonly publicOrigin?: string | null;
  /** How many engine commits the site repository is behind the engine these checks run with; absent or `null`
   *  when unknown (a site set up before its engine commit was recorded). */
  readonly engineBehind?: number | null;
  /** The fonts the engine carries (`bundled-fonts.ts`, e.g. Unageo) that the site repository's engine predates, so
   *  its build cannot load them until «Αναβάθμιση μηχανής…»; absent or empty when unknown or the push brings the
   *  engine. */
  readonly engineMissingFonts?: readonly string[];
  /** The site repository's engine predates the image frame (`srcFrame` is unknown to its strict parts schema), so a free or plain
   *  frame is refused in a parts image and drawn framed elsewhere; absent or false when unknown or the push brings the engine. */
  readonly engineLacksImageFrame?: boolean;
  /** The site repository's engine knows the image frame but not «plain» (its `image-frame.ts` has no `PLAIN_FRAME`): «plain» is refused in a
   *  parts image and in the typed service keys, and drawn with the grey tile elsewhere; absent or false when unknown or the push brings the engine. */
  readonly engineLacksPlainFrame?: boolean;
  /** The site repository's engine commit has no `src/lib/animation/schema.ts` and the document stores animation keys: the
   *  engine's strict parts schema refuses them, so the build fails; absent or false when unknown, unused or the push brings the engine. */
  readonly engineLacksAnimation?: boolean;
  /** A split doctor hero stores a `portraitAnimation` and the site repository's engine commit does not know it (`src/lib/parts/presets/doctor-hero.ts` has no such key): the portrait is drawn without its entrance; absent or false when unknown, unused or the push brings the engine. */
  readonly engineLacksPortraitAnimation?: boolean;
  /** A split doctor hero stores a `background` and the site repository's engine commit does not draw it (`src/lib/parts/presets/doctor-hero.ts` has no `heroBackground`): the photo, veil and scrim are not shown; absent or false when unknown, unused or the push brings the engine. */
  readonly engineLacksSplitBackground?: boolean;
  /** «Δοκιμαστική δημοσίευση»: client-data findings become warnings (see the module comment). */
  readonly test?: boolean;
  /**
   * Only for a site made from a client file (`handoff.fromPreset`) or a plain example site (UXF-29):
   * the doctor example it was made from and the parts its `handoff.unfilled` lists (all of them for an example site),
   * for `example_leftovers`. Absent for every other site (a starter, a blank one, an attached one, dr-deigmatias),
   * which that check never looks at.
   */
  readonly presetSite?: { readonly example: unknown; readonly unfilled: readonly string[] };
}

type CheckSeverity = "blocking" | "warning";

export const CHECK_IDS = [
  "content_invalid",
  "dropped_keys",
  "contrast",
  "parts_contrast",
  "parts_unfinished",
  "fonts",
  "font_notes",
  "missing_media",
  "placeholder_text",
  "provisioning_placeholder",
  "example_details",
  "example_leftovers",
  "placeholder_mobile",
  "sample_content",
  "seo_title",
  "seo_description",
  "seo_title_long",
  "video_no_captions",
  "newsletter_unconfigured",
  "newsletter_without_turnstile",
  "forms_without_turnstile",
  "turnstile_not_confirmed",
  "share_image_missing",
  "indexable_without_domain",
  "hidden_from_search",
  "canonical_host_mismatch",
  "redirects_ignored",
  "translation_review",
  "services_without_photo",
  "services_without_text",
  "services_short_text",
  "footer_blurb_empty",
  "contact_missing",
  "not_found_empty",
  "nav_label_empty",
  "engine_behind",
  "image_frame_engine_too_old",
  "image_frame_not_drawn",
  "portrait_animation_not_drawn",
  "split_background_not_drawn",
  "split_stock_background",
  "animation_free_image_zoom",
  "animation_engine_too_old",
  "animation_flashing",
  "animation_long_motion",
  "animation_playful_medical",
  "animation_budget",
  "animation_lcp",
  "home_empty",
  "test_indexable",
  "test_images",
] as const;
export type CheckId = (typeof CHECK_IDS)[number];

/**
 * The policy (plan 62 H2), one table: a publish is stopped only by a problem that makes the build fail or puts the
 * example's made-up facts on a live site, or that publishes English nobody has read (`translation_review`, UXF3-A).
 * Everything else is shown above the publish steps, with «Μετάβαση» where a
 * field can be opened, and the publish goes ahead. Missing English is never a stop: the site then shows the Greek text.
 */
export const CHECK_SEVERITY: Readonly<Record<CheckId, CheckSeverity>> = {
  content_invalid: "blocking",
  dropped_keys: "blocking",
  fonts: "blocking",
  missing_media: "blocking",
  provisioning_placeholder: "blocking",
  example_details: "blocking",
  example_leftovers: "blocking",
  placeholder_mobile: "blocking",
  sample_content: "blocking",
  home_empty: "blocking",
  test_indexable: "blocking",
  translation_review: "blocking",
  contrast: "warning",
  parts_contrast: "warning",
  parts_unfinished: "warning",
  font_notes: "warning",
  placeholder_text: "warning",
  seo_title: "warning",
  seo_description: "warning",
  seo_title_long: "warning",
  newsletter_unconfigured: "warning",
  newsletter_without_turnstile: "warning",
  forms_without_turnstile: "warning",
  turnstile_not_confirmed: "warning",
  video_no_captions: "warning",
  share_image_missing: "warning",
  indexable_without_domain: "warning",
  hidden_from_search: "warning",
  canonical_host_mismatch: "warning",
  redirects_ignored: "warning",
  services_without_photo: "warning",
  services_without_text: "warning",
  services_short_text: "warning",
  footer_blurb_empty: "warning",
  contact_missing: "warning",
  not_found_empty: "warning",
  nav_label_empty: "warning",
  engine_behind: "warning",
  image_frame_engine_too_old: "blocking",
  image_frame_not_drawn: "warning",
  portrait_animation_not_drawn: "warning",
  split_background_not_drawn: "warning",
  split_stock_background: "warning",
  animation_free_image_zoom: "warning",
  animation_engine_too_old: "blocking",
  animation_flashing: "warning",
  animation_long_motion: "warning",
  animation_playful_medical: "warning",
  animation_budget: "warning",
  animation_lcp: "warning",
  test_images: "warning",
};

/**
 * The checks about the client's own data — what the client supplies before a real launch, and what a site made from
 * the example lacks: the starter's «Γράψτε εδώ…» copy, the example doctor's details (names, phone, e-mail,
 * address, domain, also inside SEO texts), what a site made from a client file still holds of the example
 * (`example_leftovers`), the demo mobile, the pages' Greek SEO titles and descriptions, and the
 * content gaps (service photos and texts, footer, 404 and menu copy). A test publish shows them as warnings.
 * Every other check guards the site's integrity: the blocking ones among them (`CHECK_SEVERITY`) block in every mode —
 * parsing and dropped keys, missing media, fonts, `REPLACE-AT-PROVISIONING` (a set-up value, not client data: the
 * deploy or an integration fails on it), `sample: true` on an indexable site (the build fails), an empty home page
 * (the build fails), and the test publish's own `test_indexable`.
 */
export const CLIENT_DATA_CHECKS: ReadonlySet<CheckId> = new Set<CheckId>([
  "placeholder_text",
  "example_details",
  "example_leftovers",
  "placeholder_mobile",
  "seo_title",
  "seo_description",
  "newsletter_unconfigured",
  "share_image_missing",
  "services_without_photo",
  "services_without_text",
  "services_short_text",
  "footer_blurb_empty",
  "contact_missing",
  "not_found_empty",
  "nav_label_empty",
]);

/**
 * One problem: what, in a full Greek sentence, and where, at most `MAX_ITEMS`: fields as the editor names them
 * («Αρχική → 1. Κεντρική εικόνα → Όνομα ιατρού (EN)», `fieldPlaceList`), pages by their tab name, services
 * by their name.
 */
export interface CheckFinding {
  readonly id: CheckId;
  readonly severity: CheckSeverity;
  /** About the client's own data (`CLIENT_DATA_CHECKS`): only a warning in a test publish. */
  readonly clientData: boolean;
  readonly message: string;
  readonly items: readonly string[];
  /** The fields of `items` with their document paths, when the finding is about fields: «Μετάβαση» opens each. */
  readonly links?: readonly FieldLink[];
}

export interface PrePublishReport {
  /** `true` when nothing blocks the publish. */
  readonly ok: boolean;
  readonly blocking: readonly CheckFinding[];
  readonly warnings: readonly CheckFinding[];
}

/** The most locations one finding lists, so a document full of placeholders still gives a readable report. */
export const MAX_ITEMS = 50;

/** The slug of the home page: the one page every site must serve. */
const HOME_SLUG = "home";
const CONTACT_SLUG = "contact";

/** Text markers shorter than this are too common to prove anything (a short surname inside another word). */
const MIN_MARKER_LENGTH = 6;


// ---------------------------------------------------------------------------------------------------------
// Small helpers

/** Lower case, without accents, final sigma as σ: «Ιατρείο» and «ΙΑΤΡΕΙΟ» compare equal. */
const normalizeText = matchKey;

function digitsOf(value: unknown): string {
  return typeof value === "string" ? value.replace(/\D/g, "") : "";
}

function isBlank(value: unknown): boolean {
  return typeof value !== "string" || value.trim() === "";
}

/** The Greek text of a `Localized` value, or `""`. */
function greekText(value: unknown): string {
  return isRecord(value) && typeof value.el === "string" ? value.el : "";
}

function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many;
}

/** A finding; whether it blocks is the id's entry in `CHECK_SEVERITY`, never decided where it is made. */
function finding(id: CheckId, message: string, items: readonly string[] = []): CheckFinding {
  const unique = [...new Set(items)];
  return { id, severity: CHECK_SEVERITY[id], clientData: CLIENT_DATA_CHECKS.has(id), message, items: unique.slice(0, MAX_ITEMS) };
}

/** A finding about fields: their places as items (`fieldPlaceList`) and, for «Μετάβαση», their paths. */
function fieldsFinding(id: CheckId, message: string, content: unknown, paths: readonly (readonly PathPart[])[]): CheckFinding {
  const links = fieldPlaceLinks(content, paths).slice(0, MAX_ITEMS);
  return { ...finding(id, message, links.map((link) => link.label)), links };
}

/** The key of a bilingual text's English half (`{ el, en }`). */
const ENGLISH_HALF = "en";

/**
 * Whether the checks skip the English halves of the raw document: a Greek-only site (`identity.englishEnabled` off) builds no
 * English page, and the editor shows no English half to go to (UXF2 V3-5 review R3). Ticking English brings the rows back.
 */
function skipsEnglishHalves(raw: unknown): boolean {
  return isRecord(raw) && isRecord(raw.identity) && raw.identity.englishEnabled === false;
}

/** Whether `path` ends in a text's English half. */
function isEnglishHalf(path: readonly PathPart[]): boolean {
  return path[path.length - 1] === ENGLISH_HALF;
}

/** Calls `visit` with every string in `value` and its path; `visitObject` with every object. */
function walk(
  value: unknown,
  path: PathPart[],
  visit: (text: string, path: PathPart[]) => void,
  visitObject: (object: Record<string, unknown>, path: PathPart[]) => void = () => {},
): void {
  if (typeof value === "string") {
    visit(value, path);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => walk(item, [...path, index], visit, visitObject));
    return;
  }
  if (!isRecord(value)) return;
  visitObject(value, path);
  for (const [key, child] of Object.entries(value)) walk(child, [...path, key], visit, visitObject);
}

/** The editor's name of each page (its tab), for the findings that list pages. */
function pageNames(pages: Content["pages"]): string[] {
  return pages.map((page) => pageLabel(page));
}

/** The Greek name of each service, or its address when it has none. */
function serviceNames(services: readonly DoctorService[]): string[] {
  return services.map((service) => greekText(service.name).trim() || service.slug);
}

// ---------------------------------------------------------------------------------------------------------
// Blocking: parse, contrast, media

function parseFindings(raw: unknown): { content: Content | null; findings: CheckFinding[] } {
  let content: Content;
  try {
    content = parseContent(raw);
  } catch (error) {
    // The place the Owner sees in the editor, not the schema path (R-099).
    const place = placeOfDottedPath(raw, contentIssuePath(error) ?? "content/content.json");
    const message = ui("Το περιεχόμενο του ιστότοπου δεν περνά τον έλεγχο εγκυρότητας στο πεδίο «{path}». Διορθώστε το πεδίο στον επεξεργαστή και δοκιμάστε ξανά.", { path: place });
    return { content: null, findings: [finding("content_invalid", message, [place])] };
  }
  const dropped = findDroppedKeys(raw, content, { ignore: DROPPED_KEYS_IGNORE });
  if (dropped.length === 0) return { content, findings: [] };
  const message =
    ui("Το περιεχόμενο έχει πεδία που αυτή η έκδοση της μηχανής δεν γνωρίζει και θα χάνονταν στη δημοσίευση. Αναβαθμίστε τη μηχανή ή αφαιρέστε τα πεδία πριν δημοσιεύσετε.");
  return { content, findings: [finding("dropped_keys", message, dropped)] };
}

/** The English half of every text a machine translation filled that nobody has checked yet, by its place in the document. */
function pendingReviewPaths(raw: unknown, content: Content): PathPart[][] {
  const pending = new Set(pendingReviews(content).map((pair) => pairKey(pair)));
  const paths: PathPart[][] = [];
  walk(raw, [], () => {}, (object, path) => {
    // The review list itself holds the same pairs: it is not a text of the site.
    if (path[0] === "translationReview") return;
    if (isTextPair(object) && pending.has(pairKey(object))) paths.push([...path, "en"]);
  });
  return paths;
}

/** Machine translations nobody has checked yet (p27-04): shown with «Μετάβαση» to each; the publish waits until they are checked (UXF3-A). */
function translationReviewFindings(raw: unknown, content: Content): CheckFinding[] {
  const message = translationReviewProblem(content);
  if (message === null) return [];
  const paths = pendingReviewPaths(raw, content);
  if (paths.length === 0) return [finding("translation_review", message)];
  return [fieldsFinding("translation_review", message, raw, paths)];
}

/** Colour pairs the «Στυλ» panel marks as hard to read: a warning with the panel's own failure lines (plan 62). */
function contrastFindings(content: Content): CheckFinding[] {
  const band = resolveSectionBackground(content.theme);
  const failures = validateThemeContrast(content.theme.tokens, band?.colors, resolveTintAmount(band));
  if (failures.length === 0) return [];
  const message = plural(
    failures.length,
    ui("1 ζευγάρι χρωμάτων στο «Στυλ» δεν διαβάζεται εύκολα. Διορθώστε το· η δημοσίευση συνεχίζει."),
    ui("{count} ζευγάρια χρωμάτων στο «Στυλ» δεν διαβάζονται εύκολα. Διορθώστε τα· η δημοσίευση συνεχίζει.", { count: failures.length }),
  );
  // «Μετάβαση» opens the «Στυλ» tab (any `theme.*` path does).
  const link: FieldLink = { label: ui("Στυλ → Χρώματα"), path: ["theme", "tokens"] };
  return [{ ...finding("contrast", message, failures.map((failure) => failure.message)), links: [link] }];
}

/** One part of a «Σύνθεση» found by a check: the section (or block) that holds its tree, and the part. */
interface FoundPart {
  readonly holder: readonly PathPart[];
  readonly part: Part;
}

/** Calls `visit` with every «Σύνθεση» tree of the document and the path of the section or block holding it. */
function forEachPartsTree(content: Content, visit: (root: Part, holder: readonly PathPart[]) => void): void {
  mapDocumentTrees(content, ({ root, path }) => {
    // A tree sits at `<holder>.props.root`: the «Μετάβαση» goes to its section (or block).
    visit(root, path.slice(0, -2));
    return root;
  });
}

/** The places of parts as «Αρχική → 3. Σύνθεση → Κείμενο», each with the path of its section for «Μετάβαση». */
function partLinks(content: Content, found: readonly FoundPart[]): FieldLink[] {
  const links: FieldLink[] = [];
  for (const { holder, part } of found.slice(0, MAX_ITEMS)) {
    const place = fieldPlaceLinks(content, [holder])[0];
    if (place) links.push({ label: `${place.label} → ${ui(PART_SPECS[part.kind].label)}`, path: place.path });
  }
  return links;
}

/** A finding listing parts as «Αρχική → 3. Σύνθεση → Κείμενο», each with «Μετάβαση» to its section. */
function partsFinding(id: CheckId, message: string, content: Content, found: readonly FoundPart[]): CheckFinding {
  const links = partLinks(content, found);
  return { ...finding(id, message, links.map((link) => link.label)), links };
}

/** «Σύνθεση» parts whose stored colours do not read in the theme now (after a palette change or a library insert). */
function partsContrastFindings(content: Content): CheckFinding[] {
  const found: FoundPart[] = [];
  forEachPartsTree(content, (root, holder) => {
    for (const id of treeContrastProblems(content.theme.tokens, root).keys()) {
      const part = findPart(root, id);
      if (part) found.push({ holder, part });
    }
  });
  if (found.length === 0) return [];
  const message = ui("Τα χρώματα αυτών των στοιχείων «Σύνθεσης» δεν διαβάζονται καλά με τα τωρινά χρώματα του ιστότοπου. Διορθώστε το στοιχείο με το σημάδι «Σφάλμα» πριν δημοσιεύσετε.");
  return [partsFinding("parts_contrast", message, content, found)];
}

/** The «Σύνθεση» sections and components the site leaves out until an unfinished part of theirs is fixed (D1). */
function unfinishedPartsWarnings(content: Content): CheckFinding[] {
  const found: FoundPart[] = [];
  forEachPartsTree(content, (root, holder) => {
    const unfinished = unfinishedPart(root, content.blocks, content.identity.englishEnabled);
    if (unfinished) found.push({ holder, part: unfinished.part });
  });
  if (found.length === 0) return [];
  const message = ui("Αυτές οι ενότητες «Σύνθεση» δεν θα εμφανιστούν στον ιστότοπο μέχρι να διορθωθεί το στοιχείο με το σημάδι «Σφάλμα»:");
  return [partsFinding("parts_unfinished", message, content, found)];
}

/** Each heading/body font's problems from the shared font check, as «heading (Playfair Display): …» lines. */
function fontLines(content: Content, mediaPaths: ReadonlySet<string>, blocking: boolean): string[] {
  const lines: string[] = [];
  for (const role of FONT_ROLES) {
    if (!Object.hasOwn(content.theme.fonts, role)) continue;
    const font = content.theme.fonts[role];
    const problems = fontProblems(font, googleFamilyInfo, mediaPaths).filter((problem) => problem.blocking === blocking);
    const name = font.family.trim() === "" ? role : `${role} (${font.family.trim()})`;
    for (const problem of problems) lines.push(`${name}: ${problem.text}`);
  }
  return lines;
}

/** Each text style the site reads whose weight its font does not load (A24), as «kicker: …» lines. */
function textStyleWeightLines(content: Content): string[] {
  const lines: string[] = [];
  for (const { key } of TEXT_STYLE_NAMES) {
    if (!Object.hasOwn(content.theme.textStyles, key)) continue;
    const problem = textStyleWeightProblem(key, content.theme.textStyles[key], content.theme.fonts);
    if (problem) lines.push(`${key}: ${problem.text}`);
  }
  return lines;
}

/** Each heading/body font the engine carries that the site's engine predates (plan 40 F8), as «heading (Unageo): …». */
function engineFontLines(content: Content, missingFonts: readonly string[]): string[] {
  const lines: string[] = [];
  for (const role of FONT_ROLES) {
    if (!Object.hasOwn(content.theme.fonts, role)) continue;
    const font = content.theme.fonts[role];
    const family = googleFamilyName(font.family);
    if (font.source !== "google" || family === null || !missingFonts.includes(family)) continue;
    const text = ui("Η «{family}» χρειάζεται νεότερη μηχανή. Επιλέξτε πρώτα «Αναβάθμιση μηχανής…» από το μενού του ιστότοπου.", { family });
    lines.push(`${role} (${family}): ${text}`);
  }
  return lines;
}

function fontFindings(content: Content, mediaPaths: readonly string[], engineMissingFonts: readonly string[]): CheckFinding[] {
  const files = new Set(mediaPaths);
  const findings: CheckFinding[] = [];
  const blocking = [...fontLines(content, files, true), ...engineFontLines(content, engineMissingFonts)];
  if (blocking.length > 0) {
    const message = ui("Η κατασκευή του ιστότοπου δεν μπορεί να φορτώσει μια γραμματοσειρά. Διορθώστε τη στο «Στυλ» → «Γραμματοσειρές».");
    findings.push(finding("fonts", message, blocking));
  }
  const notes = [...fontLines(content, files, false), ...textStyleWeightLines(content)];
  if (notes.length > 0) {
    findings.push(finding("font_notes", ui("Οι γραμματοσειρές έχουν παρατηρήσεις (η δημοσίευση συνεχίζει):"), notes));
  }
  return findings;
}

function missingMediaFindings(raw: unknown, mediaPaths: Iterable<string>): CheckFinding[] {
  const missing = findMissingMediaRefs(raw, mediaPaths);
  const sentence = mediaCountSentence(missing.length);
  if (sentence === null) return [];
  const message = `${sentence} ${ui("Ανεβάστε τα αρχεία ή αφαιρέστε τις αναφορές τους πριν δημοσιεύσετε.")}`;
  return [finding("missing_media", message, missing)];
}

// ---------------------------------------------------------------------------------------------------------
// Blocking: placeholders

function isPlaceholderText(text: string): boolean {
  return isGreekStarterCopy(text) || isEnglishStarterCopy(text);
}

function placeholderTextFindings(raw: unknown): CheckFinding[] {
  const starterCopy: PathPart[][] = [];
  const provisioning: PathPart[][] = [];
  const skipEnglish = skipsEnglishHalves(raw);
  walk(raw, [], (text, path) => {
    if (skipEnglish && isEnglishHalf(path)) return;
    if (isPlaceholderText(text)) starterCopy.push(path);
    if (text.includes(UNPROVISIONED_PLACEHOLDER)) provisioning.push(path);
  });

  const findings: CheckFinding[] = [];
  if (starterCopy.length > 0) {
    const message = plural(
      starterCopy.length,
      ui("Βρέθηκε 1 προσωρινό κείμενο του προτύπου («Γράψτε εδώ…»). Γράψτε το δικό σας κείμενο ή διαγράψτε το πριν δημοσιεύσετε."),
      ui("Βρέθηκαν {count} προσωρινά κείμενα του προτύπου («Γράψτε εδώ…»). Γράψτε το δικό σας κείμενο ή διαγράψτε το πριν δημοσιεύσετε.", { count: starterCopy.length }),
    );
    findings.push(fieldsFinding("placeholder_text", message, raw, starterCopy));
  }
  if (provisioning.length > 0) {
    const message = ui("Το περιεχόμενο έχει ακόμη την προσωρινή τιμή {placeholder}. Αντικαταστήστε την με την πραγματική τιμή πριν δημοσιεύσετε.", { placeholder: UNPROVISIONED_PLACEHOLDER });
    findings.push(fieldsFinding("provisioning_placeholder", message, raw, provisioning));
  }
  return findings;
}

/** How a finding names a `wrangler.jsonc` that cannot be read as JSONC. */
const WRANGLER_FILE = "wrangler.jsonc";

/** A setting's path as `wrangler-compare.ts` writes it: `vars.NAME`, `kv_namespaces[0].id`. */
function settingPath(path: readonly PathPart[]): string {
  return path.map((part, index) => (typeof part === "number" ? `[${part}]` : index === 0 ? part : `.${part}`)).join("");
}

/**
 * The settings of a `wrangler.jsonc` text still at the placeholder, as paths. The retired `/admin` settings are left
 * out first (`withoutRetiredSettings`): an older site's file may still hold its Access AUD placeholder, which nothing
 * reads any more and the next engine upgrade removes. A file that cannot be read is named whole when it holds one.
 */
function wranglerPlaceholderPaths(text: string): string[] {
  let config: unknown;
  try {
    config = parseJsonc(text);
  } catch {
    return text.includes(UNPROVISIONED_PLACEHOLDER) ? [WRANGLER_FILE] : [];
  }
  const paths: string[] = [];
  walk(withoutRetiredSettings(config), [], (value, path) => {
    if (value.includes(UNPROVISIONED_PLACEHOLDER)) paths.push(settingPath(path));
  });
  return paths;
}

/** The placeholders left in the site's `wrangler.jsonc`: the deploy fails on each one. */
function wranglerFindings(wranglerConfig: string | null): CheckFinding[] {
  if (wranglerConfig === null) return [];
  const unfilled = wranglerPlaceholderPaths(wranglerConfig);
  if (unfilled.length === 0) return [];
  const message = ui("Η ρύθμιση του ιστότοπου για το Cloudflare (wrangler.jsonc) έχει ακόμη την προσωρινή τιμή {placeholder}. Ολοκληρώστε πρώτα τα βήματα της «Πρώτης δημοσίευσης…», ώστε να συμπληρωθεί.", { placeholder: UNPROVISIONED_PLACEHOLDER });
  return [finding("provisioning_placeholder", message, unfilled)];
}

/** What identifies the example doctor in an example document: names, e-mail, address, domain, phone, number. */
interface ExampleMarkers {
  readonly texts: readonly string[];
  readonly phoneDigits: readonly string[];
}

/**
 * The example doctor's name in its other forms (finding 14 of the test handover): the Greek genitive and accusative
 * («του Δρ. Ιωάννη Παπαδόπουλου», «τον Δρ. Παπαδόπουλο»), «Δρ. + surname», the English «Dr. Papadopoulos» and the
 * practice's genitive («του Ιατρείου Παπαδόπουλος»).
 */
function nameFormMarkers(practice: Record<string, unknown>, identity: Record<string, unknown>): string[] {
  const forms: string[] = [];
  const greekName = greekText(practice.doctorName);
  if (greekName) {
    const { full, short } = greekNameForms(greekName);
    forms.push(full.genitive, full.accusative, short.nominative, short.genitive, short.accusative);
  }
  const englishName = isRecord(practice.doctorName) && typeof practice.doctorName.en === "string" ? practice.doctorName.en : "";
  const englishTitle = englishName ? greekNameForms(englishName).title : "";
  if (englishTitle) forms.push(`${englishTitle} ${surnameOf(englishName)}`);
  const practiceName = greekText(identity.name);
  if (practiceName) forms.push(practiceGenitive(practiceName));
  return forms;
}

/** Every web address of an example: all of them point at the fictional practice (its profiles, its map). */
function exampleLinks(example: unknown): string[] {
  const links: string[] = [];
  walk(example, [], (text) => {
    if (/^https?:\/\//i.test(text.trim())) links.push(text.trim());
  });
  return links;
}

function exampleMarkers(examples: readonly unknown[]): ExampleMarkers {
  const texts: string[] = [];
  const phoneDigits: string[] = [];
  for (const example of examples) {
    if (!isRecord(example)) continue;
    const identity = isRecord(example.identity) ? example.identity : {};
    const contact = isRecord(example.contact) ? example.contact : {};
    const practice = isRecord(example.practice) ? example.practice : {};
    const address = isRecord(contact.address) ? contact.address : {};
    const candidates = [
      ...Object.values(isRecord(identity.name) ? identity.name : {}),
      ...Object.values(isRecord(practice.doctorName) ? practice.doctorName : {}),
      ...nameFormMarkers(practice, identity),
      ...exampleLinks(example),
      identity.domain,
      contact.email,
      contact.phone,
      address.street,
      // A plain string in an older example, `{ el, en }` since SITE-006: either way each text is a marker.
      ...(isRecord(practice.registrationNo) ? Object.values(practice.registrationNo) : [practice.registrationNo]),
    ];
    for (const candidate of candidates) {
      if (typeof candidate !== "string") continue;
      const normalized = normalizeText(candidate.trim());
      if (normalized.length >= MIN_MARKER_LENGTH) texts.push(normalized);
    }
    for (const phone of [contact.phone, contact.mobile]) {
      const digits = digitsOf(phone);
      if (digits.length > 0) phoneDigits.push(digits);
    }
  }
  return { texts, phoneDigits };
}

function exampleFindings(raw: unknown, examples: readonly unknown[]): CheckFinding[] {
  const markers = exampleMarkers(examples);
  const found: PathPart[][] = [];
  const skipEnglish = skipsEnglishHalves(raw);
  walk(raw, [], (text, path) => {
    // Candidate reviews are a pool the site never shows: they cannot put the example's links or names online.
    if (path[0] === "rating" && path[1] === "candidates") return;
    if (skipEnglish && isEnglishHalf(path)) return;
    // A prop the section's layout hides has no field to open: it cannot block publishing.
    if (isHiddenSectionField(raw, path)) return;
    const normalized = normalizeText(text);
    if (markers.texts.some((marker) => normalized.includes(marker))) found.push(path);
  });
  const contact = isRecord(raw) && isRecord(raw.contact) ? raw.contact : {};
  for (const field of ["phone", "mobile"] as const) {
    const digits = digitsOf(contact[field]);
    if (digits.length > 0 && markers.phoneDigits.includes(digits)) found.push(["contact", field]);
  }
  // The example's rating, featured reviews and services (plan 62): invented figures and quotes must never go live.
  found.push(...exampleSamplePaths(raw, exampleSampleMarkers(examples)));
  if (found.length === 0) return [];
  const baseMessage =
    ui("Ο ιστότοπος έχει ακόμη στοιχεία του ιατρού του παραδείγματος (όνομα, τηλέφωνο, email, διεύθυνση, σύνδεσμοι, βαθμολογία, κριτικές ή υπηρεσίες). Αντικαταστήστε τα με τα στοιχεία του πελάτη ή αφαιρέστε τα πριν δημοσιεύσετε.");
  // A review is a row of a list, not a field: say how it goes (the row's «Αφαίρεση» moves it out of the site).
  const hasReview = found.some((path) => path[0] === "rating" && path[1] === "featuredReviews");
  const message = hasReview ? `${baseMessage} ${ui("Μια κριτική φεύγει από τον ιστότοπο με «Αφαίρεση» στην κάρτα «Βαθμολογία» των «Ρυθμίσεων ιστότοπου».")}` : baseMessage;
  return [fieldsFinding("example_details", message, raw, found)];
}

/**
 * What a site made from a client file still holds of the example (RS-UX-FIX-04, UX-035): the parts its client file left
 * out and the example's own prose — the specialty's claims under the client's name, the placeholder legal sentences
 * (`siteLeftovers`) — each as a row with its «Μετάβαση». `example_details` cannot see these: the example doctor's
 * name is already the client's. The check reads the document and changes no page.
 */
function exampleLeftoverFindings(raw: unknown, presetSite: PrePublishInput["presetSite"]): CheckFinding[] {
  if (!presetSite) return [];
  const skipEnglish = skipsEnglishHalves(raw);
  const rows = siteLeftovers(presetSite.example, raw, presetSite.unfilled).filter((row) => !(skipEnglish && row.path.endsWith(`.${ENGLISH_HALF}`)));
  if (rows.length === 0) return [];
  const links = rows.map((row): FieldLink => ({ label: row.where, path: row.path.split(".").map((part) => (/^\d+$/.test(part) ? Number(part) : part)) }));
  const message = ui("Ο ιστότοπος κρατά ακόμη κείμενα ή στοιχεία του παραδείγματος που δεν έδωσε ο πελάτης (π.χ. ειδικότητα, υπηρεσίες, βιογραφικό, φωτογραφίες). Αντικαταστήστε τα ή αφαιρέστε τα πριν δημοσιεύσετε.");
  // Every row is listed (the list «Τι λείπει πριν τη δημοσίευση» shows them all), not only the first `MAX_ITEMS`.
  return [{ ...finding("example_leftovers", message), items: links.map((link) => link.label), links }];
}

function placeholderMobileFindings(raw: unknown, content: Content): CheckFinding[] {
  if (!isPlaceholderMobile(content.contact.mobile)) return [];
  const message =
    ui("Το κινητό τηλέφωνο (WhatsApp / Viber) είναι ο δοκιμαστικός αριθμός του προτύπου. Γράψτε τον πραγματικό αριθμό ή αφήστε το πεδίο κενό.");
  return [fieldsFinding("placeholder_mobile", message, raw, [["contact", "mobile"]])];
}

/** `sample: true` entries make the build fail once the site is indexable (`assertNoSampleContentOnIndexableSite`). */
function sampleFindings(raw: unknown, content: Content): CheckFinding[] {
  if (content.identity.noindex) return [];
  const samples: PathPart[][] = [];
  walk(raw, [], () => {}, (object, path) => {
    if (object.sample === true) samples.push(path);
  });
  if (samples.length === 0) return [];
  const sampleCount = samples.length;
  const message = plural(
    sampleCount,
    ui("Ο ιστότοπος επιτρέπει την εμφάνιση στις μηχανές αναζήτησης, αλλά έχει ακόμη 1 δείγμα περιεχομένου του προτύπου (για παράδειγμα κριτικές ή προσφορές). Αντικαταστήστε ή διαγράψτε τα δείγματα, αλλιώς η κατασκευή του ιστότοπου θα αποτύχει."),
    ui("Ο ιστότοπος επιτρέπει την εμφάνιση στις μηχανές αναζήτησης, αλλά έχει ακόμη {count} δείγματα περιεχομένου του προτύπου (για παράδειγμα κριτικές ή προσφορές). Αντικαταστήστε ή διαγράψτε τα δείγματα, αλλιώς η κατασκευή του ιστότοπου θα αποτύχει.", { count: sampleCount }),
  );
  return [fieldsFinding("sample_content", message, raw, samples)];
}

// ---------------------------------------------------------------------------------------------------------
// The served pages: an empty home blocks, missing SEO texts warn

/** The pages the site serves (the same list as the sitemap and the menu). */
function servedPages(content: Content): Content["pages"] {
  const served = new Set(routablePages(resolvedPages(content), SECTION_TYPE_SET).map((page) => page.slug));
  return content.pages.filter((page) => served.has(page.slug));
}

/**
 * «Αρχική» with no visible section is not served, and the Cloudflare build then fails («Built, but not routable:
 * out/el.html»). Caught here, before the push, with «Μετάβαση» to the page (practice handoff 2026-10-13, plan 62).
 */
function homeEmptyFindings(content: Content): CheckFinding[] {
  const homeIsServed = servedPages(content).some((page) => page.slug === HOME_SLUG);
  if (homeIsServed) return [];
  const message = ui("Η «Αρχική» δεν έχει καμία ορατή ενότητα, οπότε ο ιστότοπος δεν μπορεί να κατασκευαστεί. Προσθέστε μια ενότητα (π.χ. «Κεντρική εικόνα») ή εμφανίστε μια κρυφή και ενεργοποιήστε τη σελίδα.");
  const home = content.pages.find((page) => page.slug === HOME_SLUG);
  if (!home) return [finding("home_empty", message)];
  // «Μετάβαση» opens the page's tab, where its sections are added.
  const link: FieldLink = { label: pageLabel(home), path: ["pages", content.pages.indexOf(home), "sections"] };
  return [{ ...finding("home_empty", message, [link.label]), links: [link] }];
}

/**
 * A served page without its own Greek title or description gets one written at build time from the practice's name,
 * speciality and city (`defaultSeoTexts`). A warning: texts of its own read better in a search result.
 */
function seoFindings(content: Content): CheckFinding[] {
  const pages = servedPages(content);
  const noTitle = pages.filter((page) => isBlank(greekText(page.seo?.title)));
  const noDescription = pages.filter((page) => isBlank(greekText(page.seo?.description)));

  const findings: CheckFinding[] = [];
  if (noTitle.length > 0) {
    const message = plural(
      noTitle.length,
      ui("1 σελίδα δεν έχει δικό της τίτλο για τις μηχανές αναζήτησης στα Ελληνικά· ο ιστότοπος γράφει έναν από το όνομα, την ειδικότητα και την πόλη. Για καλύτερο αποτέλεσμα συμπληρώστε τον «Τίτλο στο Google (Ελληνικά)» στις ρυθμίσεις της σελίδας."),
      ui("{count} σελίδες δεν έχουν δικό τους τίτλο για τις μηχανές αναζήτησης στα Ελληνικά· ο ιστότοπος γράφει έναν από το όνομα, την ειδικότητα και την πόλη. Για καλύτερο αποτέλεσμα συμπληρώστε τον «Τίτλο στο Google (Ελληνικά)» στις ρυθμίσεις κάθε σελίδας.", { count: noTitle.length }),
    );
    findings.push({ ...finding("seo_title", message, pageNames(noTitle)), links: pageLinks(content, noTitle, "title") });
  }
  if (noDescription.length > 0) {
    const message = plural(
      noDescription.length,
      ui("1 σελίδα δεν έχει δική της περιγραφή για τις μηχανές αναζήτησης στα Ελληνικά· ο ιστότοπος γράφει μία από το όνομα, την ειδικότητα και την πόλη. Για καλύτερο αποτέλεσμα συμπληρώστε την «Περιγραφή στο Google» (ΕΛ) στις ρυθμίσεις της σελίδας."),
      ui("{count} σελίδες δεν έχουν δική τους περιγραφή για τις μηχανές αναζήτησης στα Ελληνικά· ο ιστότοπος γράφει μία από το όνομα, την ειδικότητα και την πόλη. Για καλύτερο αποτέλεσμα συμπληρώστε την «Περιγραφή στο Google» (ΕΛ) στις ρυθμίσεις κάθε σελίδας.", { count: noDescription.length }),
    );
    findings.push({ ...finding("seo_description", message, pageNames(noDescription)), links: pageLinks(content, noDescription, "description") });
  }
  return findings;
}

/** «Μετάβαση» to each page's Greek SEO field, named by its full place, so a title row and a description row of one page differ. */
function pageLinks(content: Content, pages: Content["pages"], field: "title" | "description"): FieldLink[] {
  const paths = pages.slice(0, MAX_ITEMS).map((page) => ["pages", content.pages.indexOf(page), "seo", field, "el"]);
  return fieldPlaceLinks(content, paths);
}

/**
 * Titles a search result will cut: the title the visitor sees is the typed one plus « | <site name>» (the home page's
 * stands alone), so the editor's own counter can say "fits" for a text that does not. A warning, never a block. «Μετάβαση»
 * opens the title's field in the language that is too long.
 */
function longTitleWarnings(content: Content): CheckFinding[] {
  const long = longSeoTitles(content);
  if (long.length === 0) return [];
  const pagePaths = long.filter((title) => title.kind === "page").map((title) => ["pages", content.pages.findIndex((page) => page.slug === title.slug), "seo", "title", title.locale]);
  const services = content.vertical === "doctor" ? content.practice.services : [];
  const servicePaths = long.filter((title) => title.kind === "service").map((title) => ["practice", "services", services.findIndex((service) => service.slug === title.slug), "seo", "title", title.locale]);
  const message = ui("Αυτοί οι τίτλοι για τις μηχανές αναζήτησης ξεπερνούν τους {max} χαρακτήρες μαζί με το όνομα του ιστότοπου, οπότε το αποτέλεσμα αναζήτησης θα τους κόψει. Συντομεύστε τους:", { max: SEO_TITLE_MAX });
  return [fieldsFinding("seo_title_long", message, content, [...pagePaths, ...servicePaths])];
}

// ---------------------------------------------------------------------------------------------------------
// Blocking: a newsletter form that could take no signup

/**
 * The form is shown but the Worker would answer every signup with 503 `newsletter_unavailable`. Client data (the
 * client's own Brevo account supplies the numbers), so a test publish only warns. The Brevo key is a Worker secret
 * these offline checks cannot see; the sentence of the editor's own warning names it.
 */
function newsletterFindings(content: Content): CheckFinding[] {
  const message = newsletterCheckSentence(newsletterSetupGaps(content));
  return message ? [finding("newsletter_unconfigured", message)] : [];
}

// ---------------------------------------------------------------------------------------------------------
// Warnings

const NEWSLETTER_NO_TURNSTILE_SENTENCE =
  "Η φόρμα newsletter δεν έχει έλεγχο Turnstile κατά των bots, οπότε bots θα μπορούσαν να στέλνουν email επιβεβαίωσης από τον λογαριασμό Brevo του πελάτη. Στην αρχική σελίδα της Restoria ανοίξτε το μενού ⋯ του ιστότοπου → «Κλειδί Brevo…», επικολλήστε το κλειδί και δημοσιεύστε ξανά.";

/**
 * A newsletter form whose Brevo list and template are set, but the document has no Turnstile site key (plan 45,
 * B-09): signups would reach Brevo with only the per-IP limit in front. «Κλειδί Brevo…» adds the check (the Worker's
 * secret is invisible to these offline checks; the site key is what the form shows). A warning, since the
 * Worker refuses every signup anyway while the Brevo key is missing.
 */
function newsletterTurnstileWarnings(content: Content): CheckFinding[] {
  if (!isNewsletterShown(content)) return [];
  const { listId, doiTemplateId } = content.integrations.brevo;
  if (!isBrevoId(listId) || !isBrevoId(doiTemplateId)) return [];
  if (content.integrations.turnstile.siteKey) return [];
  return [finding("newsletter_without_turnstile", ui(NEWSLETTER_NO_TURNSTILE_SENTENCE))];
}

/**
 * Form delivery switched on with no Turnstile site key (RS-AUDIT-COMPONENTS ENGINE-05, `deliveryLacksTurnstile`), on a
 * site that places a form: the form draws itself inert (`DefinitionForm`), and this says so before the publish. A
 * site with no form on a page has nothing to say. A warning, like `newsletter_without_turnstile`, with «Μετάβαση» to
 * the switch.
 */
function formsTurnstileWarnings(raw: unknown, content: Content): CheckFinding[] {
  if (!deliveryLacksTurnstile(content) || !isFormPlaced(content)) return [];
  return [fieldsFinding("forms_without_turnstile", ui(FORMS_NO_TURNSTILE_SENTENCE), raw, [["integrations", "formDelivery", "enabled"]])];
}

const TURNSTILE_NOT_CONFIRMED_SENTENCE =
  "Ο ιστότοπος έχει φόρμα ή newsletter, αλλά δεν έχει επιβεβαιωθεί ότι το Turnstile είναι έτοιμο: το widget πρέπει να έχει ως hostnames {hosts} και ο Worker του πελάτη το μυστικό TURNSTILE_SECRET_KEY. Χωρίς αυτά οι εγγραφές και τα μηνύματα δεν ελέγχονται κατά των bots ή το widget δείχνει σφάλμα 110200. Ακολουθήστε το βήμα «Έλεγχος κατά των spam (Turnstile)» στον «Οδηγό παράδοσης…» και επιβεβαιώστε το εκεί· η δημοσίευση δεν εμποδίζεται.";
const TURNSTILE_HOST_MISSING_SENTENCE =
  "Ο ιστότοπος έχει φόρμα ή newsletter και το Turnstile είχε επιβεβαιωθεί, αλλά η διεύθυνση {hosts} δεν ήταν τότε στα hostnames του widget. Προσθέστε την στο widget (Cloudflare → Application security → Turnstile → το widget → Hostname Management) και επιβεβαιώστε ξανά το βήμα «Έλεγχος κατά των spam (Turnstile)» στον «Οδηγό παράδοσης…»· η δημοσίευση δεν εμποδίζεται.";
const TURNSTILE_HOSTS_MISSING_SENTENCE =
  "Ο ιστότοπος έχει φόρμα ή newsletter και το Turnstile είχε επιβεβαιωθεί, αλλά οι διευθύνσεις {hosts} δεν ήταν τότε στα hostnames του widget. Προσθέστε τις στο widget (Cloudflare → Application security → Turnstile → το widget → Hostname Management) και επιβεβαιώστε ξανά το βήμα «Έλεγχος κατά των spam (Turnstile)» στον «Οδηγό παράδοσης…»· η δημοσίευση δεν εμποδίζεται.";

/**
 * A site that shows a form or a newsletter, with its Turnstile hostnames and secret not confirmed (RS-TURNSTILE-HANDOVER).
 * The editor never reads Cloudflare or a secret here, so «confirmed» is the Owner's tick in the handover guide
 * (`deploy.turnstileHosts`); an address the site gained since (a domain) is not in that list. A warning only: publishing
 * is never blocked, and a site not set up yet (no address) has nothing to confirm.
 */
function turnstileConfirmedWarnings(content: Content, hosts: TurnstileHosts | undefined): CheckFinding[] {
  if (!hosts || hosts.needed.length === 0) return [];
  if (!isNewsletterShown(content) && !isFormPlaced(content)) return [];
  const missing = unconfirmedTurnstileHosts(hosts);
  if (missing.length === 0) return [];
  const missingSentence = missing.length > 1 ? TURNSTILE_HOSTS_MISSING_SENTENCE : TURNSTILE_HOST_MISSING_SENTENCE;
  const sentence = hosts.confirmed.length === 0 ? TURNSTILE_NOT_CONFIRMED_SENTENCE : missingSentence;
  return [finding("turnstile_not_confirmed", ui(sentence, { hosts: missing.join(", ") }))];
}

function domainWarnings(content: Content, domain: string | null): CheckFinding[] {
  if (content.identity.noindex || !isBlank(domain)) return [];
  const message =
    ui("Ο ιστότοπος επιτρέπει την εμφάνιση στις μηχανές αναζήτησης, αλλά δεν έχει ακόμη δικό του τομέα. Οι μηχανές αναζήτησης θα καταγράψουν τη διεύθυνση workers.dev· συνδέστε πρώτα τομέα με «Σύνδεση τομέα…» ή ενεργοποιήστε το «Εκτός μηχανών αναζήτησης».");
  return [finding("indexable_without_domain", message)];
}

/**
 * The mirror of `domainWarnings` (plan 40 A21): a site that has its own domain connected and is still hidden from
 * search engines (`identity.noindex`) says so on every normal publish. New sites start hidden (`startHidden`,
 * `src/lib/start-hidden.ts`) and the launch flips it by hand, so this is the reminder for a launch that was
 * forgotten; before a domain is connected hidden is the normal state and nothing is said. A warning, with the field
 * it is switched at. A test publish needs the site hidden and says so itself (`TEST_PUBLISH_WARNING`).
 */
function hiddenFindings(raw: unknown, content: Content, domain: string | null, test: boolean): CheckFinding[] {
  if (!content.identity.noindex || isBlank(domain) || test) return [];
  const message =
    ui("Ο ιστότοπος έχει δικό του τομέα αλλά είναι ακόμη κρυφός από τις μηχανές αναζήτησης (είναι ενεργό το «Εκτός μηχανών αναζήτησης»), όπως κάθε νέος ιστότοπος. Αν έχει ανοίξει επίσημα, απενεργοποιήστε το· αλλιώς δεν θα εμφανίζεται στο Google.");
  return [fieldsFinding("hidden_from_search", message, raw, [["identity", "noindex"]])];
}

/**
 * The mirror of the domain switch (SEO-06): a site with its own domain connected whose pages would still name another
 * address — «Τομέας» (`identity.domain`) left on the workers.dev address — would tell Google, in every canonical link,
 * the sitemap and the structured data, that workers.dev is the real address. The address a build names is the build's
 * own rule (`pickServerUrl`): the editor's `RESTORIA_PUBLIC_ORIGIN` (`publicOrigin`, for a site made here) over the field.
 * Nothing to say while there is no connected domain, while the build has no address to compare (no field, no origin: it
 * stops on its own), or while the host is the domain. A warning, with the field it is changed at.
 */
function canonicalHostFindings(raw: unknown, content: Content, domain: string | null, publicOrigin: string | null | undefined): CheckFinding[] {
  if (isBlank(domain)) return [];
  const origin = pickServerUrl({ explicit: undefined, publicOrigin: publicOrigin ?? undefined, domain: content.identity.domain || null, fallback: undefined });
  if (!origin) return [];
  let host: string;
  try {
    host = new URL(origin).host.toLowerCase();
  } catch {
    return [];
  }
  const connected = (domain ?? "").trim().toLowerCase();
  if (host === connected) return [];
  const message = ui("Ο ιστότοπος έχει συνδεδεμένο τομέα ({domain}), αλλά οι σελίδες του θα δηλώσουν ως διεύθυνσή τους το «{host}»: το Google θα το θεωρήσει κύρια διεύθυνση. Αλλάξτε το «Τομέας» στον τομέα {domain} και δημοσιεύστε ξανά, πριν ανοίξετε τον ιστότοπο στις μηχανές αναζήτησης.", { domain: connected, host });
  return [fieldsFinding("canonical_host_mismatch", message, raw, [["identity", "domain"]])];
}

/**
 * Redirects the host drops: past its limits (2,000 plain rules, 100 with `*` or `:name`, 1,000 characters a line)
 * or with a path it does not apply (two `*`, one `:name` twice). The site is published all the same and they only do
 * nothing (plan 40 A22), so a warning, never a block; the editor says the same under the list (`redirectLimits`).
 */
function redirectFindings(content: Content): CheckFinding[] {
  const { ignored } = redirectLimits(content);
  if (ignored.length === 0) return [];
  const message = plural(
    ignored.length,
    ui("1 ανακατεύθυνση δεν θα λειτουργήσει στον δημοσιευμένο ιστότοπο· ο διακομιστής την αγνοεί. Δείτε τη λίστα στις «Ρυθμίσεις ιστότοπου» → «Για προχωρημένους»."),
    ui("{count} ανακατευθύνσεις δεν θα λειτουργήσουν στον δημοσιευμένο ιστότοπο· ο διακομιστής τις αγνοεί. Δείτε τη λίστα στις «Ρυθμίσεις ιστότοπου» → «Για προχωρημένους».", { count: ignored.length }),
  );
  const items = ignored.map((row) => ui("Ανακατεύθυνση {number}: {reason}", { number: row.index + 1, reason: ignoredRedirectReason(row.why) }));
  return [finding("redirects_ignored", message, items)];
}

/**
 * No share image: the home page has no «Εικόνα κοινοποίησης» and the logo is missing or an SVG. A link to the
 * site shared in a message or on social media then previews as text only (plan 39 A2: it used to show the
 * template's stock photo). Client data: the client's own picture.
 */
function shareImageWarnings(content: Content): CheckFinding[] {
  const readers = createReaders(content, { assertSample: false });
  if (resolveShareImage(readers, routing.defaultLocale) !== null) return [];
  const message =
    "Ο ιστότοπος δεν έχει εικόνα κοινοποίησης, οπότε ένας σύνδεσμος που μοιράζεται σε μηνύματα ή σε μέσα κοινωνικής δικτύωσης εμφανίζεται μόνο με κείμενο. Επιλέξτε την «Εικόνα κοινοποίησης» στις ρυθμίσεις της αρχικής σελίδας.";
  return [finding("share_image_missing", message)];
}

/** The site root's path, as written: the checks only compare caption languages and need no real address. */
function pathAsGiven(path: unknown): string | null {
  return typeof path === "string" ? path : null;
}

/** Whether an intro video section plays a file but lacks a caption file for some language the site shows. */
function introVideoLacksCaptions(props: Record<string, unknown>, locales: readonly string[]): boolean {
  if (mapVideoSources(props.sources, pathAsGiven).length === 0) return false;
  const captioned = new Set<string>(mapVideoCaptions(props.captions, pathAsGiven).map((caption) => caption.locale));
  return locales.some((locale) => !captioned.has(locale));
}

/** Whether a «Σύνθεση» video part plays a file of the site with no caption file (an embed has the platform's own). */
function videoPartLacksCaptions(props: Record<string, unknown>): boolean {
  return isMediaFilePath(props.url) && isBlank(props.captions);
}

/** Whether the object at `path` sits on a page the site leaves out, which shows no video at all. */
function onDisabledPage(raw: unknown, path: readonly PathPart[]): boolean {
  if (path[0] !== "pages" || typeof path[1] !== "number" || !isRecord(raw) || !Array.isArray(raw.pages)) return false;
  const page = raw.pages[path[1]];
  return isRecord(page) && page.enabled === false;
}

/** Whether the section (or block) at `holder` in the raw document is marked hidden. */
function holderIsHidden(raw: unknown, holder: readonly PathPart[]): boolean {
  let node: unknown = raw;
  for (const step of holder) {
    if (!isRecord(node) && !Array.isArray(node)) return false;
    node = (node as Record<PathPart, unknown>)[step];
  }
  return isRecord(node) && node.hidden === true;
}

/** The «Υπότιτλοι» field of every intro video section that lacks captions (sections and shared blocks alike). */
function introVideoCaptionPaths(raw: unknown, locales: readonly string[]): PathPart[][] {
  const places: PathPart[][] = [];
  walk(raw, [], () => {}, (object, path) => {
    // A hidden section is left out of the site (`content-resolve.ts`), so its video is never shown.
    if (object.type !== "intro-video" || object.hidden === true || !isRecord(object.props) || onDisabledPage(raw, path)) return;
    if (introVideoLacksCaptions(object.props, locales)) places.push([...path, "props", "captions"]);
  });
  return places;
}

/** The video parts of every «Σύνθεση» that play a file with no captions. */
function videoPartsWithoutCaptions(raw: unknown, content: Content): FoundPart[] {
  const found: FoundPart[] = [];
  forEachPartsTree(content, (root, holder) => {
    // A hidden section is left out of the site, so its videos are never shown.
    if (onDisabledPage(raw, holder) || holderIsHidden(raw, holder)) return;
    for (const { part } of treeRows(root)) {
      if (part.kind === "video" && videoPartLacksCaptions(part.props)) found.push({ holder, part });
    }
  });
  return found;
}

/**
 * A video without captions fails deaf visitors and anyone watching without sound (WCAG 1.2.2). Whether a file has
 * speech cannot be read from the document, so every intro video and every video file of a «Σύνθεση» that lacks
 * captions is named, with «Μετάβαση» to its «Υπότιτλοι» field. A warning: the site works without them.
 */
function videoCaptionWarnings(raw: unknown, content: Content): CheckFinding[] {
  const sectionLinks = fieldPlaceLinks(raw, introVideoCaptionPaths(raw, siteLocales(content.identity.englishEnabled)));
  const links = [...sectionLinks, ...partLinks(content, videoPartsWithoutCaptions(raw, content))].slice(0, MAX_ITEMS);
  if (links.length === 0) return [];
  const message = ui("Αυτά τα βίντεο δεν έχουν υπότιτλους σε όλες τις γλώσσες του ιστότοπου. Αν έχουν ομιλία, όσοι δεν ακούν ή βλέπουν χωρίς ήχο δεν θα την παρακολουθήσουν. Προσθέστε αρχείο υποτίτλων (.vtt) στο πεδίο «Υπότιτλοι»:");
  return [{ ...finding("video_no_captions", message, links.map((link) => link.label)), links }];
}

type DoctorService = Extract<Content, { vertical: "doctor" }>["practice"]["services"][number];

/** A service's own page text beyond its card line: the long text or a titled part's text. */
function hasOwnText(service: DoctorService): boolean {
  const texts = [service.body, ...(service.sections ?? []).map((section) => section.text)];
  return texts.some((text) => !isBlank(greekText(text)));
}

/** Everything a service page says in Greek: the card line, the long text, the titled parts and the questions. */
function serviceGreekTexts(service: DoctorService): string[] {
  return [
    greekText(service.description),
    greekText(service.body),
    ...(service.sections ?? []).flatMap((section) => [greekText(section.heading), greekText(section.text)]),
    ...(service.faq ?? []).flatMap((item) => [greekText(item.q), greekText(item.a)]),
  ];
}

/**
 * A patient can reach the office by none of: the phone, the e-mail, the address (street, zip or area), the booking
 * action (the header button or the DoctorAnytime profile) or a served contact page (AUD-10-d-001).
 */
function contactMissing(content: Content): boolean {
  const { phone, email, address } = content.contact;
  const hasAddress = [address.street, address.zip, address.area].some((part) => !isBlank(part));
  const hasBooking = createReaders(content, { assertSample: false }).getSiteActions(routing.defaultLocale).book !== null;
  const hasContactPage = servedPages(content).some((page) => page.slug === CONTACT_SLUG);
  return isBlank(phone) && isBlank(email) && !hasAddress && !hasBooking && !hasContactPage;
}

/** The content gaps `scripts/audit-content.mjs` counts: legal, but noticed by a client after handover. Plus a thin
 *  service page (under `SERVICE_PAGE_MIN_WORDS` words), plan 36 WP3. */
function contentGapWarnings(content: Content): CheckFinding[] {
  const findings: CheckFinding[] = [];
  const services = content.vertical === "doctor" ? content.practice.services : [];

  const noPhoto = serviceNames(services.filter((service) => !service.image));
  if (noPhoto.length > 0) {
    const message = plural(
      noPhoto.length,
      ui("1 υπηρεσία δεν έχει φωτογραφία, οπότε η σελίδα της δείχνει μόνο ένα εικονίδιο."),
      ui("{count} υπηρεσίες δεν έχουν φωτογραφία, οπότε οι σελίδες τους δείχνουν μόνο ένα εικονίδιο.", { count: noPhoto.length }),
    );
    findings.push(finding("services_without_photo", message, noPhoto));
  }
  const noText = serviceNames(services.filter((service) => !hasOwnText(service)));
  if (noText.length > 0) {
    const message = plural(
      noText.length,
      ui("1 υπηρεσία δεν έχει δικό της κείμενο, οπότε η σελίδα της δείχνει μόνο τη σύντομη περιγραφή."),
      ui("{count} υπηρεσίες δεν έχουν δικό τους κείμενο, οπότε οι σελίδες τους δείχνουν μόνο τη σύντομη περιγραφή.", { count: noText.length }),
    );
    findings.push(finding("services_without_text", message, noText));
  }
  // A page with some text of its own but little of it; one with none is already listed just above.
  const shortText = serviceNames(
    services.filter((service) => hasOwnText(service) && countWords(serviceGreekTexts(service)) < SERVICE_PAGE_MIN_WORDS),
  );
  if (shortText.length > 0) {
    const message = plural(
      shortText.length,
      ui("1 υπηρεσία έχει λιγότερες από {minimum} λέξεις, οπότε η σελίδα της λέει λίγα στους επισκέπτες και στις μηχανές αναζήτησης. Προσθέστε κείμενο, ενότητες ή ερωτήσεις.", { minimum: SERVICE_PAGE_MIN_WORDS }),
      ui("{count} υπηρεσίες έχουν λιγότερες από {minimum} λέξεις, οπότε οι σελίδες τους λένε λίγα στους επισκέπτες και στις μηχανές αναζήτησης. Προσθέστε κείμενο, ενότητες ή ερωτήσεις.", { count: shortText.length, minimum: SERVICE_PAGE_MIN_WORDS }),
    );
    findings.push(finding("services_short_text", message, shortText));
  }

  if (isBlank(greekText(content.site.footer.blurb))) {
    const message = ui("Το «Κείμενο υποσέλιδου» είναι κενό, οπότε το υποσέλιδο δεν δείχνει σύντομη φράση.");
    findings.push(fieldsFinding("footer_blurb_empty", message, content, [["site", "footer", "blurb"]]));
  }
  if (contactMissing(content)) {
    const message = ui("Ο ιστότοπος δεν δίνει στον ασθενή τρόπο να επικοινωνήσει με το ιατρείο: συμπληρώστε τηλέφωνο, email ή διεύθυνση.");
    findings.push(fieldsFinding("contact_missing", message, content, [["contact", "phone"]]));
  }
  const emptyNotFound = (["title", "body"] as const)
    .filter((field) => isBlank(greekText(content.site.notFound[field])))
    .map((field) => ["site", "notFound", field]);
  if (emptyNotFound.length > 0) {
    const message = ui("Η σελίδα «δεν βρέθηκε» δεν έχει δικό της κείμενο, οπότε δείχνει το γενικό κείμενο της μηχανής.");
    findings.push(fieldsFinding("not_found_empty", message, content, emptyNotFound));
  }

  const unlabelled = pageNames(servedPages(content).filter((page) => page.nav && isBlank(greekText(page.nav.label))));
  if (unlabelled.length > 0) {
    const message = plural(
      unlabelled.length,
      ui("1 σελίδα δεν έχει όνομα στο μενού, οπότε ο σύνδεσμός της δεν εμφανίζεται."),
      ui("{count} σελίδες δεν έχουν όνομα στο μενού, οπότε οι σύνδεσμοί τους δεν εμφανίζονται.", { count: unlabelled.length }),
    );
    findings.push(finding("nav_label_empty", message, unlabelled));
  }
  return findings;
}

// ---------------------------------------------------------------------------------------------------------
// The report

/**
 * The site repository builds with an older engine than the one these checks parse with: a section type or field
 * the editor offers may fail its build or be dropped online, until «Αναβάθμιση μηχανής…» brings the engine.
 */
function engineFindings(behind: number | null | undefined): CheckFinding[] {
  if (!behind || behind <= 0) return [];
  const behindSentence = plural(
    behind,
    ui("Ο ιστότοπος κατασκευάζεται με παλαιότερη μηχανή από αυτήν του επεξεργαστή (1 αλλαγή πίσω)."),
    ui("Ο ιστότοπος κατασκευάζεται με παλαιότερη μηχανή από αυτήν του επεξεργαστή ({count} αλλαγές πίσω).", { count: behind }),
  );
  const message =
    `${behindSentence} ` +
    ui("Αν χρησιμοποιήσατε νέες ενότητες ή πεδία, επιλέξτε πρώτα «Αναβάθμιση μηχανής…» από το μενού του ιστότοπου· αλλιώς η κατασκευή μπορεί να αποτύχει ή να λείπει περιεχόμενο από τον δημοσιευμένο ιστότοπο.");
  return [finding("engine_behind", message)];
}

/**
 * A free or plain image frame (`*Frame: "free"` or `"plain"`) on an engine that predates it (IMAGE-FRAME-DESIGN §3.5, §13): a parts
 * image's `srcFrame` fails the engine's strict parts schema, so its build would fail (blocking); every other key is only ignored there,
 * and the image is drawn framed (a warning). An engine that knows «free» but not «plain» refuses «plain» in a parts image and in the
 * typed service keys (blocking), and draws every other «plain» with the grey tile (a warning). Nothing is said when the engine knows
 * the frame, or is not known.
 */
function imageFrameFindings(raw: unknown, engineLacksImageFrame: boolean | undefined, engineLacksPlainFrame: boolean | undefined): CheckFinding[] {
  if (!engineLacksImageFrame && !engineLacksPlainFrame) return [];
  const uses = freeFrameUses(raw);
  const plain = plainFrameUses(raw);
  const blocks = (engineLacksImageFrame === true && uses.parts) || (engineLacksPlainFrame === true && (plain.plainParts || plain.plainTyped));
  const warns = (engineLacksImageFrame === true && uses.other) || (engineLacksPlainFrame === true && plain.plainOther);
  const findings: CheckFinding[] = [];
  if (blocks) {
    findings.push(
      finding(
        "image_frame_engine_too_old",
        ui("Μια εικόνα σε ενότητα «Σύνθεση» ή σε υπηρεσία έχει «Ελεύθερη» ή «Χωρίς φόντο» φωτογραφία, αλλά η μηχανή του ιστότοπου είναι παλαιότερη και η κατασκευή θα αποτύχει. Επιλέξτε πρώτα «Αναβάθμιση μηχανής…» από το μενού του ιστότοπου."),
      ),
    );
  }
  if (warns) {
    findings.push(
      finding(
        "image_frame_not_drawn",
        ui("Κάποιες φωτογραφίες έχουν «Ελεύθερη (χωρίς πλαίσιο)» ή «Χωρίς φόντο», αλλά η μηχανή του ιστότοπου είναι παλαιότερη και τις δείχνει με πλαίσιο. Επιλέξτε «Αναβάθμιση μηχανής…» από το μενού του ιστότοπου· η δημοσίευση συνεχίζει."),
      ),
    );
  }
  return findings;
}

/** The hero's portrait entrance on an engine that predates it: older engines ignore the key, so the portrait just appears (a warning). */
function portraitAnimationFindings(engineLacksPortraitAnimation: boolean | undefined): CheckFinding[] {
  if (!engineLacksPortraitAnimation) return [];
  return [
    finding(
      "portrait_animation_not_drawn",
      ui("Το πορτρέτο του ιατρού έχει «Κίνηση πορτρέτου», αλλά η μηχανή του ιστότοπου είναι παλαιότερη και δεν την εμφανίζει. Επιλέξτε «Αναβάθμιση μηχανής…» από το μενού του ιστότοπου· η δημοσίευση συνεχίζει."),
    ),
  ];
}

/** The split hero's background photo on an engine that predates it: older engines ignore the key, so the photo is not shown (a warning). */
function splitBackgroundFindings(engineLacksSplitBackground: boolean | undefined): CheckFinding[] {
  if (!engineLacksSplitBackground) return [];
  return [
    finding(
      "split_background_not_drawn",
      ui("Το «Με πορτρέτο» του ιατρού έχει «Φωτογραφία φόντου», αλλά η μηχανή του ιστότοπου είναι παλαιότερη και δεν την εμφανίζει. Επιλέξτε «Αναβάθμιση μηχανής…» από το μενού του ιστότοπου· η δημοσίευση συνεχίζει."),
    ),
  ];
}

/** A split hero whose background is the example's stock photo (an older site: split did not draw it, an engine upgrade would): a warning, the owner's choice. */
function splitStockBackgroundFindings(raw: unknown, examples: readonly unknown[]): CheckFinding[] {
  const paths = splitStockBackgroundPaths(raw, examples);
  if (paths.length === 0) return [];
  const message = ui("Το «Με πορτρέτο» του ιατρού έχει ως «Φωτογραφία φόντου» τη φωτογραφία του παραδείγματος. Αλλάξτε την ή αφαιρέστε την στο «Φωτογραφία φόντου» της κεντρικής εικόνας· η δημοσίευση συνεχίζει.");
  return [fieldsFinding("split_stock_background", message, raw, paths)];
}

/**
 * The site kinds whose hover reaches a picture, and the hover target that says so: the image kind is the picture itself (the schema
 * gives it no target), a card moves the picture inside it with `target: "image"`.
 */
const IMAGE_ZOOM_KINDS: readonly { kind: string; target: string | undefined }[] = [
  { kind: "image", target: undefined },
  { kind: "card", target: FREE_IMAGE_ZOOM_TARGET },
];

/** The object stored under `key`, or an empty one: a walk down `theme.motion.components.<kind>.hover` of a document that may not have them. */
function childRecord(value: unknown, key: string): Record<string, unknown> {
  const child = isRecord(value) ? value[key] : undefined;
  return isRecord(child) ? child : {};
}

/**
 * A site-wide zoom of the image (`theme.motion.components.image` or `.card`: a `scaleUp` hover that moves the picture) while some image
 * is «Ελεύθερη»: a free image has no frame to clip the zoom, so it spills over its neighbours (IMAGE-FRAME-DESIGN §8). Said once.
 */
function freeImageZoomFindings(raw: unknown): CheckFinding[] {
  const components = childRecord(childRecord(childRecord(raw, "theme"), "motion"), "components");
  const zooms = IMAGE_ZOOM_KINDS.some(({ kind, target }) => {
    const hover = childRecord(childRecord(components, kind), "hover");
    return hover.effect === FREE_IMAGE_ZOOM_EFFECT && hover.target === target;
  });
  if (!zooms) return [];
  const uses = freeFrameUses(raw);
  if (!uses.free) return [];
  return [
    finding(
      "animation_free_image_zoom",
      ui("Το «Στυλ» μεγεθύνει τις εικόνες όταν περνά το ποντίκι, αλλά κάποιες φωτογραφίες έχουν «Ελεύθερη (χωρίς πλαίσιο)»: χωρίς πλαίσιο, η μεγέθυνση ξεχειλίζει πάνω από τα διπλανά στοιχεία. Αφαιρέστε τη μεγέθυνση ή επιλέξτε «Με πλαίσιο»· η δημοσίευση συνεχίζει."),
    ),
  ];
}

/** The document stores animation keys and the engine predates them (`engineLacksAnimation`): the build would fail, so this blocks. */
function animationEngineFindings(engineLacksAnimation: boolean | undefined): CheckFinding[] {
  if (!engineLacksAnimation) return [];
  const message = ui("Ο ιστότοπος έχει «Κίνηση» (σε ενότητες, στοιχεία ή στο «Στυλ»), αλλά η μηχανή του είναι παλαιότερη και η κατασκευή θα αποτύχει. Επιλέξτε πρώτα «Αναβάθμιση μηχανής…» από το μενού του ιστότοπου.");
  return [finding("animation_engine_too_old", message)];
}

/** A finding about where animations are: the places as items, each with «Μετάβαση»; nothing when there are none. */
function spotsFinding(id: CheckId, message: string, links: readonly FieldLink[]): CheckFinding[] {
  if (links.length === 0) return [];
  const shown = links.slice(0, MAX_ITEMS);
  return [{ ...finding(id, message, shown.map((link) => link.label)), links: shown }];
}

/** The animation setting's warnings (ANIMATION-DESIGN 9.2): the publish goes ahead, the site's runtime clamps the timing ones anyway. */
function animationWarnings(content: Content): CheckFinding[] {
  const spots = animationSpots(content);
  return [
    ...spotsFinding("animation_flashing", ui("Αυτή η «Αναλαμπή» αναβοσβήνει πιο γρήγορα από δύο φορές το δευτερόλεπτο· ο ιστότοπος την κρατά στο ελάχιστο των 500 ms. Αυξήστε τη διάρκεια· η δημοσίευση συνεχίζει."), spots.flashing),
    ...spotsFinding("animation_long_motion", ui("Αυτή η αυτόματη κίνηση διαρκεί πάνω από 5 δευτερόλεπτα· ο ιστότοπος τη σταματά στα 5. Μειώστε τις επαναλήψεις ή τη διάρκεια· η δημοσίευση συνεχίζει."), spots.longMotion),
    ...spotsFinding("animation_playful_medical", ui("Σε ιστότοπο ιατρού, αυτή η κίνηση είναι έντονη (παιχνιδιάρικη ή με αναλαμπές). Προτιμήστε ήρεμα εφέ· η δημοσίευση συνεχίζει."), spots.playful),
    ...spotsFinding("animation_budget", ui("Αυτές οι σελίδες έχουν πολλές κινήσεις μαζί και ο ιστότοπος φορτώνει και δείχνει πιο βαριά. Αφαιρέστε μερικές· η δημοσίευση συνεχίζει."), spots.budget),
    ...spotsFinding("animation_lcp", ui("Η πρώτη ενότητα αυτής της σελίδας έχει είσοδο «Μόλις φορτώσει η σελίδα» και το κύριο περιεχόμενο εμφανίζεται αργότερα. Επιλέξτε «Όταν φτάνει ο επισκέπτης» ή αφαιρέστε την είσοδο· η δημοσίευση συνεχίζει."), spots.lcp),
  ];
}

export const TEST_INDEXABLE_SENTENCE =
  "Η δοκιμαστική δημοσίευση γίνεται μόνο για ιστότοπο κρυφό από τις μηχανές αναζήτησης. Ενεργοποιήστε το «Εκτός μηχανών αναζήτησης» στις ρυθμίσεις του ιστότοπου ή κάντε κανονική δημοσίευση.";

/** A test publish's own findings: refused while the site is indexable, and which services get a test image. */
function testFindings(raw: unknown, content: Content): CheckFinding[] {
  const findings: CheckFinding[] = [];
  if (!content.identity.noindex) findings.push(fieldsFinding("test_indexable", TEST_INDEXABLE_SENTENCE, raw, [["identity", "noindex"]]));
  const images = testImagesSentence(fillTestImages(raw).filled);
  if (images !== null) findings.push(finding("test_images", images));
  return findings;
}

/** In a test publish a blocking client-data finding is only a warning; every other finding is left as it is. */
function forTestPublish(item: CheckFinding): CheckFinding {
  return item.severity === "blocking" && item.clientData ? { ...item, severity: "warning" } : item;
}

/** Runs every check. A document that does not parse gets only the checks that need no parsed document. */
export function runPrePublishChecks(input: PrePublishInput): PrePublishReport {
  const raw = input.content;
  // Read once: two checks use the list, and an iterable may be read only once.
  const mediaPaths = [...input.mediaPaths];
  const parsed = parseFindings(raw);
  const all: CheckFinding[] = [
    ...engineFindings(input.engineBehind),
    ...imageFrameFindings(raw, input.engineLacksImageFrame, input.engineLacksPlainFrame),
    ...portraitAnimationFindings(input.engineLacksPortraitAnimation),
    ...splitBackgroundFindings(input.engineLacksSplitBackground),
    ...splitStockBackgroundFindings(raw, input.examples),
    ...freeImageZoomFindings(raw),
    ...animationEngineFindings(input.engineLacksAnimation),
    ...parsed.findings,
    ...missingMediaFindings(raw, mediaPaths),
    ...placeholderTextFindings(raw),
    ...wranglerFindings(input.wranglerConfig),
    ...exampleFindings(raw, input.examples),
    ...exampleLeftoverFindings(raw, input.presetSite),
  ];
  const content = parsed.content;
  if (content !== null) {
    all.push(
      ...contrastFindings(content),
      ...partsContrastFindings(content),
      ...unfinishedPartsWarnings(content),
      ...animationWarnings(content),
      ...fontFindings(content, mediaPaths, input.engineMissingFonts ?? []),
      ...placeholderMobileFindings(raw, content),
      ...sampleFindings(raw, content),
      ...homeEmptyFindings(content),
      ...seoFindings(content),
      ...longTitleWarnings(content),
      ...videoCaptionWarnings(raw, content),
      ...newsletterFindings(content),
      ...newsletterTurnstileWarnings(content),
      ...formsTurnstileWarnings(raw, content),
      ...turnstileConfirmedWarnings(content, input.turnstileHosts),
      ...domainWarnings(content, input.domain),
      ...hiddenFindings(raw, content, input.domain, input.test === true),
      ...canonicalHostFindings(raw, content, input.domain, input.publicOrigin),
      ...redirectFindings(content),
      ...translationReviewFindings(raw, content),
      ...shareImageWarnings(content),
      ...contentGapWarnings(content),
    );
    if (input.test) all.push(...testFindings(raw, content));
  }
  const findings = input.test ? all.map(forTestPublish) : all;
  const blocking = findings.filter((item) => item.severity === "blocking");
  const warnings = findings.filter((item) => item.severity === "warning");
  return { ok: blocking.length === 0, blocking, warnings };
}

