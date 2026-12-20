import { clsx, type ClassValue } from "clsx";

/**
 * `clsx` without `tailwind-merge`: joins the class names that are set, and settles no conflict between them.
 *
 * For the client components every public page loads (the header and its menu): `cn` (`utils.ts`) would put the whole
 * of `tailwind-merge` (~28 KB of JavaScript) into each page. Their calls hand it classes that never fight (two
 * different widths, one text colour); the buttons whose classes do (the header's two, the plain buttons) are built in
 * `navbar-classes.ts` and `button-classes.ts`, and `class-names.test.ts` checks them against `cn`. A `className` prop
 * may go through `cx` only when every caller's classes are pinned in `class-names.test.ts`; anything else that may set
 * a class twice keeps using `cn`.
 */
export function cx(...inputs: ClassValue[]): string {
  return clsx(inputs);
}
