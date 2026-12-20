import type { ReactNode } from "react";
import { siteMotion, type SectionMotion, type SiteMotion } from "@/lib/animation/components";
import { resolveKeyword } from "@/lib/keyword";
import type { Readers } from "@/lib/readers";
import { resolveSectionSizing, SIZE_PHONE_PROP, SIZE_PROP, type SectionSizing } from "@/lib/section-size";
import type { Locale } from "@/lib/types";

/*
 * What every registry entry receives, and the small prop readers the entries share (plan 34 W0 moved them
 * here verbatim from `../index.tsx` when the registry was split into one map per group).
 */

export interface SectionComponentProps {
  props: Record<string, unknown>;
  locale: Locale;
  /** "h1" for a page's first section, "h2" for every one after (plan
   * component hand-managing its own heading level. `doctor-hero` follows it
   * too (plan 39) — `npm run audit-headings` checks the built output. */
  as: "h1" | "h2";
  /** The content this page is rendered from — `builtReaders` for the built
   * site, `createReaders(draft, …)` for the /admin live preview. Entries
   * derive every piece of data here and hand it to sync, prop-driven
   * components; no component reads content on its own (design spec Unit 2). */
  readers: Readers;
  /** True for a booking slot that is not the page's own first one (a later section, or one inside a pop-up): it gives up the link-target id (`CalBookingSlot`). */
  laterBookingSlot?: boolean;
  /** True when another section of the same page draws a map (`pageDrawsMap`): the profile links then leave out the «Google Maps» one. Set only then, so a page without a map gets the props it always got. */
  pageHasMap?: boolean;
  /**
   * RS-ANIM-02 (design 4.3): what the section hands the elements inside, set by `renderSection` only when the section
   * sets `motion: "off"` or an animation with `stillOn` / `reducedMotion` (the key is left out otherwise, so the output is
   * today's). Entries hand it on beside the site's component defaults (`motionProps`).
   */
  section?: SectionMotion;
}

/** One registry entry: a section's props (already locale-resolved) in, its markup out. */
type RegistryEntry = (input: SectionComponentProps) => ReactNode;

/** Section type → entry. */
export type RegistryMap = Record<string, RegistryEntry>;

/**
 * Section type → "with these props this section draws no heading" (nothing at all, or a map, a booking calendar: no
 * heading of its own). The page gives its h1 to the first section that draws a heading, so such a first section does
 * not cost the page its h1.
 */
export type DrawsNothingMap = Record<string, (input: SectionComponentProps) => boolean>;

/**
 * The `components` and `section` props a section component takes (RS-ANIM-02, 4.3): the site's component defaults and the
 * section's context, each key present only when set, so a site that sets nothing gets exactly the props it always got
 * (`site-dump.ts` shows an undefined prop, so `undefined` would change the pinned fingerprint of the doctor's page).
 */
export function motionProps({ readers, section }: Pick<SectionComponentProps, "readers" | "section">): SiteMotion {
  return siteMotion(readers.content.theme, section);
}

/** A section's `rhythm` prop: "compact" is the doctor fork's tighter spacing, anything else —
 * unset, "classic", a typo — is today's. */
export function rhythmProp(value: unknown): "classic" | "compact" {
  return resolveKeyword(value, ["classic", "compact"], "classic");
}

/** A section's «Μέγεθος» pair (`size`, `sizePhone`), resolved; null when neither changes anything (today's look). */
export function sizeProp(props: Record<string, unknown>): SectionSizing | null {
  return resolveSectionSizing(props[SIZE_PROP], props[SIZE_PHONE_PROP]);
}

/** A text prop for a component that calls string methods on it (a template's `.replace`): the string,
 * or `undefined` for anything else — unset, a number, `null` — so a malformed prop reads as "not set"
 * instead of throwing while the site builds. */
export function textProp(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

/** A count prop (`reviews-strip.limit`): a finite number, rounded down and never negative; anything
 * else — unset, a string, `NaN` — is `undefined`, and the component keeps its own default. */
export function countProp(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : undefined;
}

/** A list-of-words prop (`reviews-strip.reviewSources`): the non-blank strings in it, in order. Not a
 * list — unset, a string, an object — is the empty list. */
export function stringListProp(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string" && item.trim() !== "")
    : [];
}

/** The clauses of a `legal` section's already-localized `props.sections`: a clause
 * missing its heading or text renders that part empty, a non-array is no clauses. */
export function legalClauses(value: unknown): { h: string; p: string }[] {
  if (!Array.isArray(value)) return [];
  return value.map((clause) => {
    const { h, p } = (clause ?? {}) as { h?: unknown; p?: unknown };
    return { h: typeof h === "string" ? h : "", p: typeof p === "string" ? p : "" };
  });
}
