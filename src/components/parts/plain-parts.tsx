import type { ReactNode } from "react";
import { outerClasses, spacerClassName } from "@/lib/parts/part-classes";
import type { DividerPart, SpacerPart } from "@/lib/parts/schema";
import { DIVIDER_CLASS, joinClasses } from "@/lib/parts/style-classes";
import { recipeDetailOf, type RenderContext } from "./context";

/* «Διαχωριστικό» and «Κενό» (plan 42 phase 2; their own file since plan 43, so a drawing takes only them). */

/** «Διαχωριστικό»: a line; a preset's line break (the footer's address) draws the old markup's `<br>`. */
export function renderDivider(part: DividerPart, context: RenderContext): ReactNode {
  const recipe = recipeDetailOf(context, part.id);
  if (recipe?.tag === "br") return <br key={part.id} />;
  return <hr key={part.id} className={recipe?.className ?? joinClasses(DIVIDER_CLASS, outerClasses(part, "block"))} />;
}

/** «Κενό»: empty room of its height, hidden from screen readers. */
export function renderSpacer(part: SpacerPart): ReactNode {
  return <div key={part.id} aria-hidden="true" className={spacerClassName(part)} />;
}
