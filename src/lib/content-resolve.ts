import { mediaOriginalUrl } from "@/lib/media-optimize";
import { PREVIEW_WIDTH, sizedMediaUrl } from "@/lib/media-thumb";
import { sectionMotionOff } from "@/lib/motion";
import type { SectionAnimation } from "@/lib/animation/schema";
import { unfinishedPart } from "@/lib/parts/editor-checks";
import { PARTS_SECTION_TYPE } from "@/lib/parts/tokens";
import { storedRoot } from "@/lib/parts/tree-edit";
import { isEnglishStarterCopy, isGreekStarterCopy } from "@/lib/starter-copy";
import type { Content } from "@/lib/schema";
import type { Locale } from "@/lib/types";

/**
 * Content-free resolvers shared by the built site (`src/lib/content.ts`) and
 * the `/admin` live preview (`createReaders()` over a draft document).
 * Nothing here imports `content/content.json`, so the preview bundle pays
 * for these functions only (live-preview design §A2, Unit 1). Moved here
 * from `content.ts` — behavior unchanged.
 */

/** A bilingual value as `content.json` stores one, or nothing at all. */
export type Loc = { el: string; en: string } | null | undefined;

/** One `pages[].sections[]` entry — inline `{type, props}`, or a `$ref` into `blocks`. */
export type SectionEntry = Content["pages"][number]["sections"][number];

/** A section entry resolved to what the section registry renders. */
export interface ResolvedSection {
  type: string;
  props: Record<string, unknown>;
  /** DRK1112: `"off"` when the section's entry keeps this one section still (`InlineSection.motion`); never set otherwise. */
  motion?: "off";
  /** RS-ANIM-02: the section's animation (`InlineSection.animation`); copied only when the entry sets one, so every other section resolves exactly as before. */
  animation?: SectionAnimation;
}

/** What `resolveSectionEntry` reads of a document: its shared blocks (a `Content`, or anything shaped like its blocks). */
export interface BlockSource {
  blocks: Readonly<Record<string, ResolvedSection>>;
}

export function isLocPair(v: unknown): v is { el: string; en: string } {
  return (
    typeof v === "object" &&
    v !== null &&
    !Array.isArray(v) &&
    Object.keys(v as object).length === 2 &&
    typeof (v as Record<string, unknown>).el === "string" &&
    typeof (v as Record<string, unknown>).en === "string"
  );
}

/**
 * Resolve a bilingual `{el,en}` pair for the requested locale (falls back to
 * `el` when the English text is empty, or is still the starter's «Write … here»
 * while the Greek one is written). Overloaded: a value known to be present resolves to a `string`; a
 * possibly-missing one (`seo?.title`, a nullable `Localized` field) keeps
 * `string | undefined`, which `getSeoSiteName()`'s caller relies on to fall
 * back (`?? t("siteName")` in `src/app/[locale]/layout.tsx`).
 */
export function L(value: { el: string; en: string }, locale: Locale): string;
export function L(value: Loc, locale: Locale): string | undefined;
export function L(value: Loc, locale: Locale): string | undefined {
  if (!value) return undefined;
  if (locale === "en" && isEnglishStarterCopy(value.en) && !isGreekStarterCopy(value.el)) return value.el;
  return (locale === "en" ? value.en : value.el) || value.el;
}

/** Recursively resolve every `{el,en}` pair inside a value to one locale. */
export function resolveLocale<T>(value: T, locale: Locale): T {
  if (isLocPair(value)) return L(value, locale) as T;
  if (Array.isArray(value)) return value.map((v) => resolveLocale(v, locale)) as T;
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [
        k,
        resolveLocale(v, locale),
      ]),
    ) as T;
  }
  return value;
}

/**
 * A site-root path: one leading `/`, then anything but another `/` or a `\` — a
 * file under the site's `public/` (e.g. `/images/video/intro-720.mp4`).
 * `//host/x` (and `/\host`, which a browser reads the same way) is another
 * site, not a path. No backslash and no control character may appear
 * anywhere either: a browser drops tab, CR and LF from a URL before parsing
 * it, so `/<TAB>/host/x` would load `//host/x` from another site (the same
 * trick `safe-urls.ts` refuses for links). Such a value is no site-root path
 * and stays below `/media/`, on the site's own origin.
 */
export const SITE_ROOT_PATH = /^\/(?![/\\])[^\\\u0000-\u001f\u007f]*$/;

/**
 * Where a site's files are served when that is not the built site's own
 * origin (plan 34 DESIGN §3.6) — the local editor's preview of a workspace
 * site: `mediaBase` for `content/media/…` files (e.g.
 * `/restoria/sites/<slug>/media/`), `publicBase` for site-root paths (e.g.
 * `/restoria/sites/<slug>/public/`). Both end in `/`. Unset or null = the
 * built site's own URLs.
 */
export interface MediaBases {
  mediaBase?: string | null;
  publicBase?: string | null;
}

/**
 * Map a media path to the URL to render. A staged override (the preview's
 * `blob:` URL for a file uploaded but not yet published) wins. Then:
 * - a site-root path is `publicBase` + the path without its `/`, or the path
 *   as written when there is no `publicBase`;
 * - anything else (`content/media/…`) is `mediaBase` + the path below
 *   `content/media/`, or the `/media/<path>` mirror `scripts/optimize-media.mjs`
 *   writes at `prebuild` (p16-01) when there is no `mediaBase`. A photo under
 *   the local editor's media route is asked for at `PREVIEW_WIDTH`
 *   (`sizedMediaUrl`, audit 37 E-10): nothing was built for a local site, so
 *   without it the preview decoded every full-size camera original.
 * Null-safe passthrough for a missing/non-string path.
 */
export function mediaUrlWith(
  overrides: ReadonlyMap<string, string> | undefined,
  path: unknown,
  bases?: MediaBases,
): string | null {
  if (typeof path !== "string" || path.length === 0) return null;
  const staged = overrides?.get(path);
  if (staged !== undefined) return staged;
  if (SITE_ROOT_PATH.test(path)) return bases?.publicBase ? bases.publicBase + path.slice(1) : path;
  if (!bases?.mediaBase) return mediaOriginalUrl(path);
  return sizedMediaUrl(bases.mediaBase + path.replace(/^content\/media\//, ""), PREVIEW_WIDTH);
}

/**
 * Resolve one `sections[]` entry to its effective `{type, props}` — either
 * the entry itself, or (for a `$ref`) the `blocks` entry it points at,
 * honoring `mode: "copy"` overriding `props` (plan 14 §4a.1/task 9).
 * `ContentSchema`'s `superRefine` guarantees `$ref` resolves in a parsed
 * document; `undefined` is only reachable for a draft mid-edit. The one
 * entry → `{type, props}` rule: the editor's outline labels, settings and
 * prop updates use it too (`section-ops.ts`, `tab-pages.tsx`).
 */
export function resolveSectionEntry(content: BlockSource, entry: SectionEntry): ResolvedSection | undefined {
  if ("type" in entry) return entry;
  const block = content.blocks[entry.$ref];
  if (!block) return undefined;
  return {
    type: block.type,
    props: entry.mode === "copy" && entry.props ? entry.props : block.props,
  };
}

/**
 * Whether `entry` places a hidden block (`Block.hidden`, a pop-up's body): such a block opens only as a pop-up
 * and is never drawn on a page, wherever it is placed (audit 38 FREE-4).
 */
export function placesHiddenBlock(content: Pick<Content, "blocks">, entry: SectionEntry): boolean {
  return "$ref" in entry && content.blocks[entry.$ref]?.hidden === true;
}

/**
 * The entries of a raw `SectionEntry[]` the site renders, resolved (not yet
 * localized), with their raw index: an entry is left out when it is hidden
 * (`hidden: true`, plan 34), when it places a hidden block
 * (`placesHiddenBlock`) or when its `$ref` names no block. The one
 * predicate `resolveSections`, `visibleSectionIndices` and the routing rules
 * (`resolvedPages` in `page-rules.ts`) share, so the preview's section
 * wrappers line up with what the registry draws and a page whose sections are
 * all hidden is routed like an empty one.
 */
export function visibleSectionEntries(
  content: Pick<Content, "blocks">,
  entries: readonly SectionEntry[],
): { index: number; section: ResolvedSection }[] {
  return entries.flatMap((entry, index) => {
    if (entry.hidden === true) return [];
    if (placesHiddenBlock(content, entry)) return [];
    const section = resolveSectionEntry(content, entry);
    return section ? [{ index, section }] : [];
  });
}

/**
 * The newsletter's older `heading` prop, merged into `title` language by language (audit 38 GAPS-02): a language
 * whose `title` is empty keeps the old `heading`'s text, instead of showing the other language's new title. Any
 * other section, or a title or heading that is not an {el,en} pair, is returned as it is.
 */
function withLegacyHeadingMerged(section: ResolvedSection): Record<string, unknown> {
  const { props } = section;
  if (section.type !== "newsletter" || !isLocPair(props.title) || !isLocPair(props.heading)) return props;
  const title = { el: props.title.el || props.heading.el, en: props.title.en || props.heading.en };
  return { ...props, title };
}

/**
 * A «Σύνθεση» whose tree has a part the site cannot draw yet (sale audit D1: a picture with no description, a
 * link still being typed, an English text missing while the site shows English) is saved, but left off the site:
 * it resolves with no tree, which draws nothing. Every other section is returned as it is.
 */
function withUnfinishedTreeLeftOut(content: Pick<Content, "blocks" | "identity">, section: ResolvedSection): Record<string, unknown> {
  return treeLeftOut(content, section) ? { ...section.props, root: undefined } : section.props;
}

/** Whether `section` is a «Σύνθεση» whose tree the site leaves off because a part of it is unfinished (see `withUnfinishedTreeLeftOut`). */
export function treeLeftOut(content: Pick<Content, "blocks" | "identity">, section: { type: unknown; props: Record<string, unknown> }): boolean {
  if (section.type !== PARTS_SECTION_TYPE) return false;
  const root = storedRoot(section.props);
  if (!root) return false;
  // A document without its identity (a test's, a blog post's pieces) shows English, as the schema's default does.
  const requireEnglish = content.identity?.englishEnabled ?? true;
  return unfinishedPart(root, content.blocks, requireEnglish) !== null;
}

/**
 * Resolve a raw `SectionEntry[]` — a page's `sections[]`, or (plan 24) a
 * blog post's identically-shaped `body` — into locale-resolved entries the
 * section registry can render, following `$ref`/`blocks` in the *given*
 * content (so a draft edit to a shared block shows in the preview). Hidden
 * entries and dangling `$ref`s are skipped (`visibleSectionEntries`); an unfinished «Σύνθεση» draws nothing.
 */
export function resolveSections(
  content: Content,
  entries: Content["pages"][number]["sections"],
  locale: Locale,
): ResolvedSection[] {
  return visibleSectionEntries(content, entries).map(({ section }) => ({
    type: section.type,
    props: resolveLocale(withLegacyHeadingMerged({ ...section, props: withUnfinishedTreeLeftOut(content, section) }), locale),
    // Written only for a section that opted out of motion or sets an animation, so every other section resolves exactly as before.
    ...(sectionMotionOff(section) ? { motion: "off" as const } : {}),
    ...(section.animation ? { animation: section.animation } : {}),
  }));
}

/**
 * The raw indices (into `entries`) of the sections `resolveSections` renders,
 * in order: `resolveSections(c, e, l)[i]` comes from `e[visibleSectionIndices(c, e)[i]]`.
 * The editor's preview tags each rendered section with its raw index, so a
 * click on the canvas finds the entry to edit even with hidden ones in between.
 */
export function visibleSectionIndices(content: Content, entries: readonly SectionEntry[]): number[] {
  return visibleSectionEntries(content, entries).map(({ index }) => index);
}

/**
 * No-API-key Google Maps embed URL (plan 17 §3, 2026-07-29 delta). Prefers a
 * `cid` pulled out of `presence.googleMaps` — the decimal id a Google
 * Business Profile's own Maps link almost always carries — over the older
 * "Share → Embed a map" copy-paste flow. Falls back to a `query`/coords
 * embed (a geocoded address, else bare lat/lng) only when no `cid` is present.
 */
export function buildMapEmbedUrl(
  googleMapsUrl: string | null,
  coords: { lat: number; lng: number } | null,
  query?: string,
): string | null {
  const cid = extractCid(googleMapsUrl);
  if (cid) return `https://maps.google.com/maps?cid=${cid}&output=embed`;
  if (!coords) return null;
  const q = query ? encodeURIComponent(query) : `${coords.lat},${coords.lng}`;
  return `https://maps.google.com/maps?q=${q}&z=16&output=embed`;
}

/**
 * The Google Maps page a visitor can open for an embed URL that `buildMapEmbedUrl` made (UXF-37): the same address
 * without `output=embed`. Null for any other embed (a pasted `maps/embed?pb=…` URL has no page of its own to link),
 * so the placeholder never offers a broken link.
 */
export function mapOpenUrl(embedSrc: string): string | null {
  try {
    const url = new URL(embedSrc);
    const isKeylessEmbed = url.origin === "https://maps.google.com" && url.pathname === "/maps" && url.searchParams.get("output") === "embed";
    if (!isKeylessEmbed) return null;
    url.searchParams.delete("output");
    return url.toString();
  } catch {
    return null;
  }
}

function extractCid(url: string | null): string | null {
  if (!url) return null;
  try {
    const cid = new URL(url).searchParams.get("cid");
    return cid && /^\d+$/.test(cid) ? cid : null;
  } catch {
    return null;
  }
}

/**
 * Refuses to build once a `sample: true` entry would actually reach an
 * indexable site — zod validates shape, never truthfulness, so nothing else
 * stops a copied template fixture from shipping an invented review under a
 * real client's name. "Public" = `identity.noindex === false`, the same
 * launch flip `docs/developer/RUNBOOK/` guards by hand — while `noindex` is true
 * (prospect demo) samples render normally. Thrown from the accessor itself
 * (`createReaders` with `assertSample: true`), so the build aborts during
 * "Collecting page data" and writes no `out/`.
 */
export function assertNoSampleContentOnIndexableSite(
  kind: string,
  sampleCount: number,
  noindex: boolean,
): void {
  if (sampleCount === 0 || noindex) return;
  throw new Error(
    `content.json: ${sampleCount} sample ${kind}(s) on a site with identity.noindex=false — ` +
      `replace or delete them (docs/developer/CONTENT-SCHEMA/ § Sample content).`,
  );
}
