/**
 * The site's component defaults (`theme.motion.components`) and the section's own context, as the drawers receive them (4.3).
 * A site kind is never a CSS selector: the server reads it here, once per section, and the drawing point of each element of
 * that kind merges it into the element's own attributes (`resolve.ts`). Unset means nothing: `componentDefaults` returns
 * `undefined`, no key is added to `PartsData`, and no prop reaches a section component.
 */
import { ComponentAnimations, type ComponentAnimation } from "./schema";
import { COMPONENT_KINDS, type ComponentKind } from "./vocabulary";

/** The kinds that set something to draw, each as the theme stores it. */
export type ComponentDefaults = Partial<Record<ComponentKind, ComponentAnimation>>;

/** What a section hands its elements (4.3, `SectionComponentProps.section`): off, or the devices and the reduced-motion choice they inherit. */
export interface SectionMotion {
  off?: true;
  stillOn?: NonNullable<ComponentAnimation["stillOn"]>;
  reducedMotion?: NonNullable<ComponentAnimation["reducedMotion"]>;
}

/** The two things a drawer reads from the site; each key is left out when it is not set. */
export interface SiteMotion {
  components?: ComponentDefaults;
  section?: SectionMotion;
}

/** Whether a kind sets any group to draw (`stillOn` or `reducedMotion` alone moves nothing). */
function hasGroup(animation: ComponentAnimation): boolean {
  return animation.hover !== undefined || animation.play !== undefined || animation.follow !== undefined;
}

/**
 * The site's kinds that set an animation, or `undefined` when `theme.motion.components` is absent, holds no group, or does
 * not parse (a document the schema refuses draws no default, never a crash). Read on the server only.
 */
export function componentDefaults(theme: { motion?: { components?: unknown } }): ComponentDefaults | undefined {
  const stored = theme.motion?.components;
  if (stored === undefined) return undefined;
  const parsed = ComponentAnimations.safeParse(stored);
  if (!parsed.success) return undefined;
  const kept: ComponentDefaults = {};
  for (const kind of COMPONENT_KINDS) {
    const animation = parsed.data[kind];
    if (animation && hasGroup(animation)) kept[kind] = animation;
  }
  return Object.keys(kept).length > 0 ? kept : undefined;
}

/**
 * The context a section hands down (`renderSection`): `{ off: true }` for a section with `motion: "off"`, else its `stillOn` and
 * `reducedMotion`, each only when set; `undefined` when the section sets none of them (so the output is today's).
 */
export function sectionMotion(section: { motion?: unknown; animation?: { stillOn?: SectionMotion["stillOn"]; reducedMotion?: SectionMotion["reducedMotion"] } }): SectionMotion | undefined {
  if (section.motion === "off") return { off: true };
  const { stillOn, reducedMotion } = section.animation ?? {};
  if (stillOn === undefined && reducedMotion === undefined) return undefined;
  return { ...(stillOn === undefined ? {} : { stillOn }), ...(reducedMotion === undefined ? {} : { reducedMotion }) };
}

/** The `components` and `section` entries a registry entry hands on, each key only when set (`{}` for neither). */
export function siteMotion(theme: { motion?: { components?: unknown } }, section: SectionMotion | undefined): SiteMotion {
  const components = componentDefaults(theme);
  return { ...(components === undefined ? {} : { components }), ...(section === undefined ? {} : { section }) };
}
