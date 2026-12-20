import { createContext, createElement, useContext, type ComponentPropsWithRef, type ReactNode } from "react";
import { childHeading } from "@/lib/heading-level";

/** The heading levels a settings form's group titles use (`h6` for a group inside a group inside a card). */
type SubgroupLevel = "h3" | "h4" | "h5" | "h6";

/** A level a parent fixes, or `"auto"`: the level of where the form is drawn (a form that calls no hook cannot read it itself). */
export type SubgroupLevelChoice = SubgroupLevel | "auto";

/**
 * The level of a form's group titles (UXF2-B4-L). A form does not know where it is drawn: in the inspector (whose
 * title is an h2) its groups are h3, inside a «Ρυθμίσεις ιστότοπου» card (whose title is an h3) they are h4, so the
 * outline a screen reader lists never skips or repeats a level.
 */
const SubgroupLevelContext = createContext<SubgroupLevel>("h3");

/** Says «the group titles under here are `level`», for every form drawn inside (a group's own rows: one level below its title). */
export function SubgroupLevelProvider({ level, children }: { level: SubgroupLevel; children?: ReactNode }) {
  return <SubgroupLevelContext value={level}>{children}</SubgroupLevelContext>;
}

/** The level a group title has here: `nested` for a title under another group title of the same form. */
export function useSubgroupLevel(nested = false): SubgroupLevel {
  const level = useContext(SubgroupLevelContext);
  // One step below; `h6` stays `h6` (HTML has no h7).
  return nested ? childHeading(level) : level;
}

type SubgroupTitleProps = Omit<ComponentPropsWithRef<"h3">, "className"> & {
  /** One step below the group titles of the form (a title inside a group). */
  nested?: boolean;
  /** A level the caller fixes (a form told its place by its parent); it wins over the surroundings. */
  level?: SubgroupLevelChoice;
};

/** A group title in a settings form: `h3` in the inspector, `h4` in a settings card (see `SubgroupLevelContext`). */
export function SubgroupTitle({ nested = false, level, ...props }: SubgroupTitleProps) {
  const surroundingLevel = useSubgroupLevel(nested);
  // createElement with the tag name: a tag held in a variable reads to the linter as a component made during render.
  return createElement(level === undefined || level === "auto" ? surroundingLevel : level, { className: "field-subgroup-title", ...props });
}
