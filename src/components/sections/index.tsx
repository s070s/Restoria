import { useTranslations } from "next-intl";
import { type ComponentType, type ReactNode } from "react";
import { AnimationPlays, AnimationRuntime } from "@/components/shared/animation-runtime-lazy";
import { PopupDialog } from "@/components/shared/popup-dialog";
import { PopupLinks } from "@/components/shared/popup-links-lazy";
import { SectionFocus } from "@/components/shared/section-focus-lazy";
import { sectionMotion } from "@/lib/animation/components";
import { needsAnimationPlays, needsAnimationRuntime, sectionWrapperMotion, type MotionOutput } from "@/lib/animation/resolve";
import { isCalcomSetUp } from "@/lib/cal-booking-page";
import { contactSkipIndex } from "@/lib/contact-skip";
import type { ResolvedSection } from "@/lib/content-resolve";
import { bandFrameClass, HERO_SECTION_TYPE, type BandFrame } from "@/lib/page-rules";
import { pagePopups, type PagePopup } from "@/lib/popups";
import type { Readers } from "@/lib/readers";
import { FOCUS_NOSCRIPT_CSS, resolveSectionFocus } from "@/lib/section-look";
import { CONTACT_SKIP_ID } from "@/lib/site-chrome";
import { GRAIN_ATTRIBUTE } from "@/lib/section-grain";
import { GRAIN_PROP } from "@/lib/tone";
import type { Locale } from "@/lib/types";
import { ADDED_REGISTRY } from "./registry/added";
import { BLANK_SECTIONS, pageDrawsMap } from "./registry/blank";
import { HEADING_TEXT_MISSING } from "./registry/heading-text";
import { lastBandPosition, withSectionBand } from "./section-band";
import { MEDIA_DRAWS_NOTHING, MEDIA_REGISTRY } from "./registry/media";
import { MEDIA_LISTS_DRAWS_NOTHING, MEDIA_LISTS_REGISTRY } from "./registry/media-lists";
import { PARTS_REGISTRY } from "./registry/parts";
import { PEOPLE_DRAWS_NOTHING, PEOPLE_REGISTRY } from "./registry/people";
import { PRACTICE_REGISTRY } from "./registry/practice";
import type { DrawsNothingMap, RegistryMap } from "./registry/props";
import { TEXT_DRAWS_NOTHING, TEXT_REGISTRY } from "./registry/text";

/**
 * The section registry (plan 14 task 4): maps each `content.json` section
 * `type` to the component that renders it. This is the seam the CMS
 * (plan 15) and the Restoria builder (plan 06) add/reorder sections through.
 *
 * Composed from one map per group (`./registry/*`, plan 34 §7.1), so packages that add variants to
 * different groups never edit the same file.
 */
export const registry: RegistryMap = {
  ...PEOPLE_REGISTRY,
  ...PRACTICE_REGISTRY,
  ...MEDIA_REGISTRY,
  ...MEDIA_LISTS_REGISTRY,
  ...TEXT_REGISTRY,
  ...ADDED_REGISTRY,
  ...PARTS_REGISTRY,
};

/** The section type whose slot the booking links lead to. */
const BOOKING_SECTION_TYPE = "cal-booking";

/** The entries that can say their section draws no heading (see `DrawsNothingMap`). */
const drawsNothing: DrawsNothingMap = { ...PEOPLE_DRAWS_NOTHING, ...MEDIA_DRAWS_NOTHING, ...MEDIA_LISTS_DRAWS_NOTHING, ...TEXT_DRAWS_NOTHING };

/**
 * The entries that can say their section draws NOTHING (no markup at all, as against `drawsNothing`'s «no heading»): the same
 * entries where that is what they mean, `BLANK_SECTIONS` where it is not (a map and a booking calendar draw content but no heading).
 */
const drawsNoMarkup: DrawsNothingMap = { ...drawsNothing, ...BLANK_SECTIONS };

/**
 * Index of the first section that draws a heading (the page's h1), or -1. A section that draws no markup at all draws no heading
 * either (a services list while the site has no service yet: a new client's services page, live run 2026-12-10).
 */
function firstDrawnIndex(sections: readonly ResolvedSection[], locale: Locale, readers: Readers): number {
  return sections.findIndex((section) => {
    const input = { props: section.props, locale, as: "h2" as const, readers };
    const noHeading = drawsNothing[section.type]?.(input) === true;
    const noMarkup = drawsNoMarkup[section.type]?.(input) === true;
    return !noHeading && !noMarkup;
  });
}

/** What the editor's wrapper around one rendered section receives (see `SectionEditorMarks`). */
export interface SectionSlotProps {
  /** The section's RAW index in `page.sections` (hidden and unresolvable entries counted). */
  index: number;
  type: string;
  /** `"off"` when the section keeps itself still (`InlineSection.motion`): the slot then carries `data-motion="off"`. */
  motion?: "off";
  /** RS-ANIM-02: the `data-ra-*` attributes and `--ra-*` properties of a section with its own entrance (`sectionWrapperMotion`); the slot then carries them like `data-motion`. */
  animation?: MotionOutput;
  children: ReactNode;
}

/**
 * A section that opted out of motion (`InlineSection.motion: "off"`), drawn on a public page: its markup inside one
 * `display: contents` element that carries `data-motion="off"`, which `globals.css` and `Reveal` read like the site-wide
 * level, so the wrapper changes no layout. Only such a section gets it; every other section's markup is what it was.
 */
function MotionOffScope({ children }: { children: ReactNode }) {
  return (
    <div data-motion="off" className="contents">
      {children}
    </div>
  );
}

/**
 * A section with its own entrance (`InlineSection.animation.enter`), drawn on a public page: its markup inside one
 * `display: contents` element that carries the entrance's `data-ra-*` attributes and `data-ra-scope="section"`. The wrapper has
 * no box, so it never animates itself: the runtime registers its element children (RS-ANIM-03). Only such a section gets it.
 */
function AnimationScope({ animation, children }: { animation: MotionOutput; children: ReactNode }) {
  return (
    <div className="contents" {...animation.attributes} style={animation.style}>
      {children}
    </div>
  );
}

/**
 * Editor mode (plan 34, DESIGN §3.5), passed only by the `/admin/preview` frame — never by a public route,
 * whose markup therefore stays byte for byte what it was. Every array is aligned with `sections` (the i-th
 * rendered section): `indices[i]` is its raw index (`visibleSectionIndices`), `keys[i]` its stable
 * `sectionKey`, `epochs[i]` a counter the preview bumps to remount it (after an inline text edit). `Slot` is
 * the preview's own client component, so no editor code is imported here or reaches a public bundle.
 */
export interface SectionEditorMarks {
  indices: readonly number[];
  keys: readonly string[];
  epochs?: readonly number[];
  Slot: ComponentType<SectionSlotProps>;
}

/**
 * One section's markup: the registry entry of its type, with the heading level its place on the page gives it
 * ("h1" for the first drawn section, "h2" after), or `null` for a type the registry lacks. The one rule
 * `SectionRenderer` and the editor's preview (which draws each section on its own) both follow.
 * `laterBookingSlot` is set by the page's loop for a booking section that is not the page's first (and for every pop-up).
 */
export function renderSection(section: ResolvedSection, position: number, locale: Locale, readers: Readers, laterBookingSlot = false, pageHasMap = false): ReactNode | null {
  const render = registry[section.type];
  if (!render) return null;
  // The section's context for the elements inside (4.3): a key only when the section sets something, so unset output is today's.
  const context = sectionMotion(section);
  const node = render({
    props: section.props,
    locale,
    as: position === 0 ? "h1" : "h2",
    readers,
    ...(laterBookingSlot ? { laterBookingSlot } : {}),
    ...(pageHasMap ? { pageHasMap } : {}),
    ...(context ? { section: context } : {}),
  });
  // «Υφή» (RS-UI-GRAIN, `section-grain.ts`): a wrapper the stylesheet finds the section's root by; only for the exact `true`.
  if (node === null || (section.props as Record<string, unknown>)[GRAIN_PROP] !== true) return node;
  return <div {...{ [GRAIN_ATTRIBUTE]: "" }}>{node}</div>;
}

export { lastBandPosition, pageDrawsMap, withSectionBand };

/** Whether the registry draws `type` (an unknown type is skipped). */
export function hasSectionRenderer(type: string): boolean {
  return Object.hasOwn(registry, type);
}

/**
 * Each section's place among the sections that have a renderer (`withSectionBand`'s `position`), so a section of an unknown type
 * never uses up a band colour, nor does one whose component draws nothing for its content (an `insurance` with no insurer and
 * no fee, social links with no entry: `drawsNoMarkup`): such a section has no band (`null`, no wrapper), so the colours keep
 * alternating around it. The page and the editor's preview both number their bands with it, so they agree.
 */
export function bandPositions(sections: readonly ResolvedSection[], locale: Locale, readers: Readers): (number | null)[] {
  let drawn = 0;
  const pageHasMap = pageDrawsMap(sections, locale, readers);
  return sections.map((section) => {
    if (!hasSectionRenderer(section.type)) return null;
    const empty = drawsNoMarkup[section.type];
    if (empty?.({ props: section.props, locale, as: "h2", readers, ...(pageHasMap ? { pageHasMap } : {}) })) return null;
    return drawn++;
  });
}

/** The pop-ups the page's sections open (`pagePopups`, audit 38 FREE-1) that the registry can draw. */
export function sectionPopups(sections: readonly ResolvedSection[], locale: Locale, readers: Readers): PagePopup[] {
  return pagePopups(readers.content.blocks, sections, locale).filter((popup) => hasSectionRenderer(popup.section.type));
}

/**
 * The page's pop-ups (`sectionPopups`), each drawn once as a closed `<dialog>` after the sections, with the tiny
 * `PopupLinks` that opens them. Drawn only by a page that has one: a page without keeps exactly the React tree
 * it had (the same generated ids), so its markup and scripts stay byte for byte what they were.
 */
export function PopupDialogs({ popups, locale, readers }: { popups: readonly PagePopup[]; locale: Locale; readers: Readers }) {
  const t = useTranslations("common");
  return (
    <>
      {popups.map((popup) => (
        <PopupDialog key={popup.id} blockId={popup.id} closeLabel={t("close")}>
          {renderSection(popup.section, 1, locale, readers, true)}
        </PopupDialog>
      ))}
      <PopupLinks />
    </>
  );
}

/** Renders a page's ordered sections via the registry, then their pop-ups; unknown types are skipped. */
export function SectionRenderer({
  sections,
  locale,
  readers,
  editor,
  look = true,
  bandFrame,
  pageTitle,
}: {
  sections: ResolvedSection[];
  locale: Locale;
  readers: Readers;
  editor?: SectionEditorMarks;
  /** False for a page that is an article (a blog post): its sections get no band and no focus effect (`theme.sections` is the look of pages). */
  look?: boolean;
  /** The frame the route's `<main>` would give the sections (a legal page's narrow column): with a band it moves inside each band, so the bands run the full width (`bandFrameClass`). */
  bandFrame?: BandFrame;
  /**
   * The page's own title (the string its `<title>` uses), passed by the public routes only. When no section draws a heading, or the
   * section that opens the page has no heading text (`HEADING_TEXT_MISSING`), the page draws it as a visually hidden h1, so every page
   * keeps one non-empty h1. Without it (the editor's preview, a blog post's body) nothing changes.
   */
  pageTitle?: string;
}) {
  const firstDrawn = firstDrawnIndex(sections, locale, readers);
  const headingIndex = Math.max(firstDrawn, 0);
  const headingSection = sections[headingIndex];
  const headingTextMissing = headingSection ? HEADING_TEXT_MISSING[headingSection.type]?.({ props: headingSection.props, locale, as: "h1", readers }) === true : false;
  const titleFallback = pageTitle?.trim() && (firstDrawn === -1 || headingTextMissing) ? <h1 key="page-title" className="sr-only">{pageTitle}</h1> : null;
  // A page that needs no fallback returns exactly the tree it always did (the same generated ids, byte for byte).
  const withTitle = (tree: ReactNode): ReactNode => (titleFallback ? <>{titleFallback}{tree}</> : tree);
  // Only the page's first booking section keeps the link-target id of its slot; a pop-up's slot never does.
  const firstBookingIndex = sections.findIndex((section) => section.type === BOOKING_SECTION_TYPE);
  const theme = readers.getContent().theme;
  const bands = bandPositions(sections, locale, readers);
  const lastBand = lastBandPosition(bands);
  // A page that draws a map leaves the «Google Maps» chip out of its profile links (`presenceForPage`).
  const pageHasMap = pageDrawsMap(sections, locale, readers);
  // The section the header's second skip link jumps to (RS-UI-C12).
  const contactIndex = contactSkipIndex(sections, {
    calcomSetUp: isCalcomSetUp(readers.getContent().integrations.calcom),
    hasForm: (id) => readers.getFormDefinition(id) !== null,
  });
  const drawn = sections.map((section, index) => {
    if (!hasSectionRenderer(section.type)) return null;
    const isLaterBooking = section.type === BOOKING_SECTION_TYPE && index !== firstBookingIndex;
    const rendered = renderSection(section, index === headingIndex ? 0 : 1, locale, readers, isLaterBooking, pageHasMap);
    // The jump target of the header's second skip link sits inside the band, so no element comes between two bands
    // (the sibling rules of the blend and the backdrop hero match `.section-band` right after a band). `sr-only` keeps it out of
    // the page's flow; `tabIndex={-1}` lets the jump take the keyboard focus there.
    const node = index === contactIndex ? (
      <>
        <span id={CONTACT_SKIP_ID} tabIndex={-1} className="sr-only" />
        {rendered}
      </>
    ) : rendered;
    return SectionRendererSlot({ section, index, node, editor, look, theme, bands, lastBand, bandFrame });
  });
  const popups = sectionPopups(sections, locale, readers);
  // The entrance script (RS-ANIM-03), drawn once and only on a page that holds an element with a scroll entrance, and the play script
  // (RS-ANIM-04), only on a page that holds a play the script starts: any other page keeps exactly the React tree it had (the same
  // generated ids), so its markup and scripts stay byte for byte what they were.
  const runtime = needsAnimationRuntime([...sections, ...popups.map((popup) => popup.section)], readers.getContent().blocks);
  const plays = needsAnimationPlays([...sections, ...popups.map((popup) => popup.section)], readers.getContent().blocks, readers.getContent().theme);
  // The section focus script (RS-SITE-LOOK-01), drawn only on a page of a site that sets `theme.sections.focus`, and never in the editor's frame.
  const focus = look && !editor && resolveSectionFocus(theme) !== null;
  return withTitle(SectionRendererTail({ drawn, popups, locale, readers, runtime, plays, focus }));
}

/**
 * One drawn section in its slot: the editor's `Slot` (keyed by the section's stable key) or the public `SectionSlot`, with the
 * section's band when the page has a look. A plain function, called by `SectionRenderer` for each section.
 */
function SectionRendererSlot({
  section,
  index,
  node,
  editor,
  look,
  theme,
  bands,
  lastBand,
  bandFrame,
}: {
  section: ResolvedSection;
  index: number;
  node: ReactNode;
  editor: SectionEditorMarks | undefined;
  look: boolean;
  theme: ReturnType<Readers["getContent"]>["theme"];
  bands: ReturnType<typeof bandPositions>;
  lastBand: ReturnType<typeof lastBandPosition>;
  bandFrame: BandFrame | undefined;
}) {
  if (editor) {
    // Keyed by the section's stable key, not its position: a section inserted or moved above does not
    // remount the ones below (images, consent embeds, video facades and carousels keep their state).
    const Slot = editor.Slot;
    const entrance = sectionWrapperMotion(section);
    return (
      <Slot key={`${editor.keys[index]}-${editor.epochs?.[index] ?? 0}`} index={editor.indices[index]} type={section.type} motion={section.motion} {...(entrance ? { animation: entrance } : {})}>
        {look ? withSectionBand(node, theme, bands[index], false, bands[index] === lastBand, undefined, bands[index] === 0 && section.type === HERO_SECTION_TYPE) : node}
      </Slot>
    );
  }
  // A section with motion off writes no `data-ra-*` at all (4.2 rule 1), so its entrance is never drawn.
  const entrance = sectionWrapperMotion(section);
  const scoped = entrance ? <AnimationScope animation={entrance}>{node}</AnimationScope> : node;
  const content = section.motion === "off" ? <MotionOffScope>{node}</MotionOffScope> : scoped;
  const key = `${section.type}-${index}`;
  return (
    <SectionSlot key={key}>
      {look ? withSectionBand(content, theme, bands[index], true, bands[index] === lastBand, bandFrame && bandFrameClass(bandFrame, bands[index] === 0, bands[index] === lastBand), bands[index] === 0 && section.type === HERO_SECTION_TYPE) : content}
    </SectionSlot>
  );
}

/** The drawn sections followed by what the page adds after them: its pop-ups and the scripts it needs. A plain function. */
function SectionRendererTail({
  drawn,
  popups,
  locale,
  readers,
  runtime,
  plays,
  focus,
}: {
  drawn: ReactNode[];
  popups: PagePopup[];
  locale: Locale;
  readers: Readers;
  runtime: boolean;
  plays: boolean;
  focus: boolean;
}) {
  if (popups.length === 0 && !runtime && !plays && !focus) return <>{drawn}</>;
  if (!runtime && !plays && !focus) {
    return (
      <>
        {drawn}
        <PopupDialogs popups={popups} locale={locale} readers={readers} />
      </>
    );
  }
  return (
    <>
      {drawn}
      {popups.length > 0 ? <PopupDialogs popups={popups} locale={locale} readers={readers} /> : null}
      {runtime ? <AnimationRuntime /> : null}
      {plays ? <AnimationPlays /> : null}
      {focus ? (
        <>
          <noscript>
            <style>{FOCUS_NOSCRIPT_CSS}</style>
          </noscript>
          <SectionFocus />
        </>
      ) : null}
    </>
  );
}

function SectionSlot({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
