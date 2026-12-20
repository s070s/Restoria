import { isMediaFilePath, isVideoEmbedUrl, safeEmbedSrc, safeHref } from "@/lib/safe-urls";
import { FORM_ID_PATTERN } from "@/lib/value-formats";
import { videoEmbedSrc } from "@/lib/video-embed";
import { MAX_COMPONENT_NESTING } from "./limits";
import { withOverridesApplied } from "./overrides";
import type { Part } from "./schema";
import { PARTS_SECTION_TYPE } from "./tokens";
import { storedRoot, treeRows } from "./tree-edit";
import { isBind, textIsFilled } from "./values";

/*
 * The «Σύνθεση» editor's own check of a part (plan 42 phase 2): the values a user types that the schema would refuse
 * (`schema.ts`, §2.5 and §2.8), found without zod, which the editor must never load (`admin-imports.test.ts`). The
 * schema stays the judge on save; this only names, part by part, what keeps the section off the site meanwhile.
 *
 * An unfinished part never stops a save (sale audit D1): the schema accepts these values, and the site leaves the
 * whole «Σύνθεση» out until they are fixed (`unfinishedPart`, read by `resolveSections`). English is asked for only
 * while the site shows it (`identity.englishEnabled`).
 */

/** What is wrong with one part's own values. */
export type PartProblem = "image-alt" | "image-src" | "button-label" | "link" | "video-url" | "form-id" | "map-url";

type Target = { type?: unknown; href?: unknown } | undefined;

/** Whether a stored target is a typed link the site would not follow. */
function brokenLink(target: unknown): boolean {
  if (target === undefined || isBind(target)) return false;
  const link = target as Target;
  return link?.type === "link" && (typeof link.href !== "string" || safeHref(link.href) === undefined);
}

/** Whether a video address is one the site plays: a YouTube/Vimeo address it may frame, or a library file. */
function playableVideo(url: unknown): boolean {
  if (isBind(url)) return true;
  if (typeof url !== "string") return false;
  return isVideoEmbedUrl(url) ? videoEmbedSrc(url) !== undefined : isMediaFilePath(url);
}

/** The first problem of one part's own values, or null; `requireEnglish` off for a Greek-only site. */
export function partProblem(part: Part, requireEnglish = true): PartProblem | null {
  switch (part.kind) {
    case "image": {
      const { src, alt, decorative } = part.props;
      if (!isBind(src) && !isMediaFilePath(src)) return "image-src";
      if (decorative !== true && !isBind(src) && !textIsFilled(alt, requireEnglish)) return "image-alt";
      return null;
    }
    case "button":
      if (!textIsFilled(part.props.label, requireEnglish)) return "button-label";
      return brokenLink(part.props.target) ? "link" : null;
    case "box":
      return brokenLink(part.props?.link) ? "link" : null;
    case "video":
      return playableVideo(part.props.url) ? null : "video-url";
    case "form":
      return FORM_ID_PATTERN.test(part.props.formId) ? null : "form-id";
    case "map": {
      const embed = part.props?.embedUrl;
      return embed === undefined || safeEmbedSrc(embed) !== undefined ? null : "map-url";
    }
    default:
      return null;
  }
}

/** What a part can do that the site still draws, but not as the editor meant (it never keeps a part off the site). */
export type PartWarning = "box-link-text";

/** The trees of the site's saved components, by block id (`PartsEditorProps.componentRoots`): what a `use` part draws. */
type ComponentRoots = Readonly<Record<string, Part>>;

/** Whether a part is a «Κείμενο» with words the site draws (`renderText` draws an empty text as nothing, so it carries no link). */
function holdsWords(part: Part): boolean {
  return part.kind === "text" && textIsFilled(part.props.text, false);
}

/**
 * Whether the rows of a tree (`treeRows` already walks a list's children) hold a text that carries a box's link: a
 * text with words, or a component placed by a `use` part whose own tree holds one (with this place's overrides).
 * Without `componentRoots` a component is taken to carry it, as the caller cannot tell. A component met again on the
 * way is not walked twice, and nesting stops at `MAX_COMPONENT_NESTING`, as the site's own resolution does.
 */
function carriesLink(root: Part, componentRoots: ComponentRoots | undefined, walked: ReadonlySet<string> = new Set(), nesting = 0): boolean {
  return treeRows(root).some(({ part }) => {
    if (holdsWords(part)) return true;
    if (part.kind !== "use") return false;
    if (!componentRoots) return true;
    if (nesting >= MAX_COMPONENT_NESTING) return false;
    const { component, overrides } = part.props;
    if (walked.has(component) || !Object.hasOwn(componentRoots, component)) return false;
    const shown = overrides ? withOverridesApplied(componentRoots[component], overrides) : componentRoots[component];
    return carriesLink(shown, componentRoots, new Set([...walked, component]), nesting + 1);
  });
}

/**
 * A box with a link of its own draws that link only on its first text (`linkedWords`): a box of pictures, empty texts
 * or rich text alone shows no link at all (audit ENGINE2-12, RES-CPE-03). A warning, not a problem: the section stays
 * on the site.
 */
export function partWarning(part: Part, componentRoots?: ComponentRoots): PartWarning | null {
  if (part.kind !== "box" || part.props?.link === undefined || brokenLink(part.props.link)) return null;
  return carriesLink(part, componentRoots) ? null : "box-link-text";
}

/** Every part of the tree with a warning, by id, in document order. */
export function treeWarnings(root: Part, componentRoots?: ComponentRoots): Map<string, PartWarning> {
  const warnings = new Map<string, PartWarning>();
  for (const { part } of treeRows(root)) {
    const warning = partWarning(part, componentRoots);
    if (warning) warnings.set(part.id, warning);
  }
  return warnings;
}

/** Every part of the tree with a problem, by id, in document order. */
export function treeProblems(root: Part, requireEnglish = true): Map<string, PartProblem> {
  const problems = new Map<string, PartProblem>();
  for (const { part } of treeRows(root)) {
    const problem = partProblem(part, requireEnglish);
    if (problem) problems.set(part.id, problem);
  }
  return problems;
}

/** The site's saved components as stored (`content.blocks`): what a `use` part draws. */
export type StoredBlocks = Readonly<Record<string, { type: string; props: Record<string, unknown> }>>;

/** One unfinished part: the part (as the instance shows it, for a component's part) and its problem. */
interface UnfinishedPart {
  part: Part;
  problem: PartProblem;
}

/**
 * The first part a «Σύνθεση» tree cannot draw yet, also inside the components it places (with this place's own
 * texts and pictures), or null when the whole tree is finished. A component met again on the way (a loop the
 * document check reports) is not walked twice.
 */
export function unfinishedPart(root: Part, blocks: StoredBlocks, requireEnglish = true, walked: ReadonlySet<string> = new Set()): UnfinishedPart | null {
  for (const { part } of treeRows(root)) {
    const problem = partProblem(part, requireEnglish);
    if (problem) return { part, problem };
    if (part.kind !== "use" || walked.has(part.props.component)) continue;
    const block = Object.hasOwn(blocks, part.props.component) ? blocks[part.props.component] : undefined;
    const componentRoot = block?.type === PARTS_SECTION_TYPE ? storedRoot(block.props) : null;
    if (!componentRoot) continue;
    const shown = part.props.overrides ? withOverridesApplied(componentRoot, part.props.overrides) : componentRoot;
    const inside = unfinishedPart(shown, blocks, requireEnglish, new Set([...walked, part.props.component]));
    if (inside) return inside;
  }
  return null;
}
