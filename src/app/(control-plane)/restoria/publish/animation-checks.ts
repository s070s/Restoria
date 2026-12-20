/**
 * The animation setting's publish checks (ANIMATION-DESIGN 5.1 end, 7 rules 3, 5, 8, 25, section 9.2 RS-ANIM-06), as pure
 * data: where in the document each problem is, as «Μετάβαση» links. `checks.ts` turns them into findings with their
 * Greek text and severity (`CHECK_SEVERITY`); this file knows no severity, so the two never import each other.
 *
 * The timing rules (`flash_too_fast`, `play_too_long`) and the tone are the editor's own (`animationProblems`, `animationTone`),
 * so the panel and the publish say the same thing. The walk follows what the server draws: the enabled pages, their entries as
 * `visibleSectionEntries` resolves them (a hidden entry, a pop-up block and a dangling `$ref` are left out; a copy-mode `$ref`
 * reads its own props) and the components a «Σύνθεση» `use` part places. It skips a section with `motion: "off"`, an animation on
 * an owner the site does not draw (a video embed, a map, a list shown as a carousel, accordion, gallery or tabs: `not_drawn`)
 * and a site whose level is `off` (nothing plays there, whatever is stored).
 *
 * The budget counts an element's own animations as stored. A site component kind (`theme.motion.components`) adds nothing per
 * page: the server merges a kind into each element at its drawing point (`elementMotion`), which a check cannot replay without
 * rendering the page. Only the image kind's `parallax` could add to the budget this way (a kind's play is refused by the schema
 * unless it starts on hover or click, and a kind has no entrance), so it is one site-wide item pointing at «Στυλ → Κίνηση».
 */
import { animationProblems, type AnimationOwner } from "@/lib/animation/checks";
import { partOwner } from "@/lib/animation/edit";
import { forEachSectionAnimation } from "@/lib/animation/resolve";
import { resolveHeroLayout } from "@/lib/doctor-hero";
import { Animation, ComponentAnimation, drawnPortraitAnimation } from "@/lib/animation/schema";
import { animationTone } from "@/lib/animation/vocabulary";
import { resolveEnterExtra, resolveMotionLevel } from "@/lib/motion";
import { treeLeftOut, visibleSectionEntries } from "@/lib/content-resolve";
import { pageLabel } from "@/lib/page-labels";
import { isHiddenEverywhere } from "@/lib/parts/part-classes";
import type { Part } from "@/lib/parts/schema";
import type { Content } from "@/lib/schema";
import { ui } from "@/lib/ui-text";
import { isRecord } from "../lib/is-record";
import { fieldPlaceLinks, type FieldLink, type PathPart } from "./field-places";

/** Rule 25: the most a page holds before it is warned about. */
const MAX_AUTOMATIC_PLAYS = 3;
const MAX_PARALLAX = 2;
const MAX_ENTRANCES = 24;

/** How deep a saved component may place another before the walk stops (a loop of components never ends otherwise). */
const MAX_PLACED_DEPTH = 5;

/** Where each problem is: one link per section (or for the site's «Κίνηση»), one per page for the budget. */
interface AnimationSpots {
  flashing: FieldLink[];
  longMotion: FieldLink[];
  playful: FieldLink[];
  budget: FieldLink[];
  lcp: FieldLink[];
}

/** The «Στυλ → Κίνηση» place of the site's component defaults. */
const SITE_KINDS_LINK = (): FieldLink => ({ label: ui("Στυλ → Κίνηση"), path: ["theme", "motion", "components"] });

/** Whether any object under `value` has an `animation` key (a section's, a freeform element's `layout`, a part's `style`). */
function holdsAnimationKey(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(holdsAnimationKey);
  if (!isRecord(value)) return false;
  if (value.animation !== undefined) return true;
  return Object.values(value).some(holdsAnimationKey);
}

/**
 * Whether the raw document stores any animation key the engine of `src/lib/animation/schema.ts` reads: a section's, a
 * freeform element's or a part's `animation` (pages and shared blocks), or `theme.motion.components`. An older engine drops
 * the section and kind keys and its strict parts schema refuses the part ones, so the build fails (`animation_engine_too_old`).
 */
export function usesAnimationKeys(raw: unknown): boolean {
  if (!isRecord(raw)) return false;
  const theme = isRecord(raw.theme) ? raw.theme : {};
  const motion = isRecord(theme.motion) ? theme.motion : {};
  if (motion.components !== undefined) return true;
  return holdsAnimationKey(raw.pages) || holdsAnimationKey(raw.blocks);
}

/**
 * Whether a split doctor hero (a page's section or a shared block) stores a `portraitAnimation` the site draws. An engine without it
 * ignores the key (loose section props), so the portrait just does not move: `portrait_animation_not_drawn`, a warning.
 */
export function usesPortraitAnimation(raw: unknown): boolean {
  if (!isRecord(raw)) return false;
  const pages = Array.isArray(raw.pages) ? raw.pages : [];
  const sections = pages.flatMap((page) => (isRecord(page) && Array.isArray(page.sections) ? page.sections : []));
  const blocks = isRecord(raw.blocks) ? Object.values(raw.blocks) : [];
  return [...sections, ...blocks].some(drawsPortraitAnimation);
}

function drawsPortraitAnimation(section: unknown): boolean {
  if (!isRecord(section) || section.type !== "doctor-hero" || !isRecord(section.props)) return false;
  return resolveHeroLayout(section.props.layout) === "split" && drawnPortraitAnimation(section.props.portraitAnimation)?.enter !== undefined;
}

function blockOf(blocks: Readonly<Record<string, unknown>>, id: string): unknown {
  return Object.hasOwn(blocks, id) ? blocks[id] : undefined;
}

/** Hears one stored animation and the part it sits on (none for a section's or a freeform element's). */
type VisitAnimation = (animation: unknown, part?: Part) => void;

/**
 * Calls `visit` with every stored animation a drawn section holds, and those of the components its parts place (`use`). A part hidden on
 * every device is not drawn, nor anything inside it; a «Σύνθεση» with an unfinished part is drawn with no tree (`treeLeftOut`).
 */
function visitDrawn(section: unknown, content: Pick<Content, "blocks" | "identity">, visit: VisitAnimation, depth = 0): void {
  if (!isRecord(section) || section.motion === "off") return;
  if (isRecord(section.props) && treeLeftOut(content, { type: section.type, props: section.props })) {
    visit(section.animation);
    return;
  }
  const placed = (blockId: string) => {
    if (depth < MAX_PLACED_DEPTH) visitDrawn(blockOf(content.blocks, blockId), content, visit, depth + 1);
  };
  forEachSectionAnimation(section, visit, placed, isHiddenEverywhere);
}

/** The owner of an animation for the checks: the part's own, or a plain part for a section's and a freeform element's. */
function ownerOf(part: Part | undefined): AnimationOwner {
  return part ? partOwner(part) : "part";
}

/** What one page holds, for rule 25. */
interface PageTally {
  automaticPlays: number;
  parallax: number;
  entrances: number;
}

/** Adds one animation's automatic plays, parallax and entrances to a page's count. */
function tally(animation: Animation | ComponentAnimation, into: PageTally): void {
  const play = animation.play;
  if (play && play.effect !== "none" && (play.trigger === "load" || play.trigger === "scroll")) into.automaticPlays++;
  if (animation.follow?.effect === "parallax") into.parallax++;
  if ("enter" in animation && animation.enter && animation.enter.effect !== "none") into.entrances++;
}

function budgetReasons(count: PageTally): string[] {
  const reasons: string[] = [];
  if (count.automaticPlays > MAX_AUTOMATIC_PLAYS) reasons.push(ui("{count} αυτόματες κινήσεις (έως {max})", { count: count.automaticPlays, max: MAX_AUTOMATIC_PLAYS }));
  if (count.parallax > MAX_PARALLAX) reasons.push(ui("{count} εφέ «Παράλλαξη» (έως {max})", { count: count.parallax, max: MAX_PARALLAX }));
  if (count.entrances > MAX_ENTRANCES) reasons.push(ui("{count} στοιχεία με είσοδο (έως {max})", { count: count.entrances, max: MAX_ENTRANCES }));
  return reasons;
}

/** Adds `link` to `list` once per place. */
function addOnce(list: FieldLink[], link: FieldLink | undefined): void {
  if (link && !list.some((known) => known.label === link.label)) list.push(link);
}

/** Where every animation problem of the document is. Empty lists for a document with no animation. */
export function animationSpots(content: Content): AnimationSpots {
  const spots: AnimationSpots = { flashing: [], longMotion: [], playful: [], budget: [], lcp: [] };
  const level = resolveMotionLevel(content.theme);
  if (level === "off") return spots;
  const enterExtra = resolveEnterExtra(content.theme);
  const medical = content.vertical === "doctor";

  /** The problems and tone of one animation, listed at `link`. Returns false for an animation the site does not draw (nothing is said or counted). */
  const check = (animation: Animation | ComponentAnimation, owner: AnimationOwner, link: () => FieldLink | undefined): boolean => {
    const problems = animationProblems(animation, owner, { enterExtra });
    if (problems.some((problem) => problem.id === "not_drawn")) return false;
    const ids = problems.map((problem) => problem.id);
    if (ids.includes("flash_too_fast")) addOnce(spots.flashing, link());
    if (ids.includes("play_too_long")) addOnce(spots.longMotion, link());
    if (medical && animationTone(animation, level) !== "calm") addOnce(spots.playful, link());
    return true;
  };

  const components = content.theme.motion?.components;
  let imageParallaxEverywhere = false;
  if (isRecord(components)) {
    for (const [kind, stored] of Object.entries(components)) {
      const parsed = ComponentAnimation.safeParse(stored);
      if (!parsed.success) continue;
      check(parsed.data, "component", SITE_KINDS_LINK);
      if (kind === "image" && parsed.data.follow?.effect === "parallax") imageParallaxEverywhere = true;
    }
  }
  // The image kind's parallax moves every picture of every page: a check cannot count them, so it is one site-wide item.
  if (imageParallaxEverywhere) spots.budget.push({ label: ui("Παράλλαξη σε κάθε εικόνα του ιστότοπου"), path: SITE_KINDS_LINK().path });

  content.pages.forEach((page, pageIndex) => {
    // A page that is off is not built: nothing on it is drawn.
    if (page.enabled === false) return;
    const count: PageTally = { automaticPlays: 0, parallax: 0, entrances: 0 };
    // The entries the server draws, as it draws them (a copy-mode `$ref` reads its own props; a hidden entry or pop-up is left out).
    const drawn = visibleSectionEntries(content, page.sections);
    drawn.forEach(({ index, section }, drawnIndex) => {
      const path: PathPart[] = ["pages", pageIndex, "sections", index];
      const link = () => fieldPlaceLinks(content, [path])[0];
      visitDrawn(section, content, (stored, part) => {
        const parsed = Animation.safeParse(stored);
        if (!parsed.success) return;
        if (!check(parsed.data, ownerOf(part), link)) return;
        tally(parsed.data, count);
        // The first drawn section is what the visitor waits for: a load entrance there holds the largest paint back.
        if (drawnIndex === 0 && parsed.data.enter?.effect !== undefined && parsed.data.enter.effect !== "none" && parsed.data.enter.trigger === "load") {
          addOnce(spots.lcp, link());
        }
      });
    });
    const reasons = budgetReasons(count);
    if (reasons.length > 0) spots.budget.push({ label: `${pageLabel(page)} (${reasons.join(", ")})`, path: ["pages", pageIndex, "sections"] });
  });
  return spots;
}
