"use client";

import dynamic from "next/dynamic";

/**
 * The entrance script in its own chunk (design 6.3, the `popup-links-lazy.tsx` pattern): `sections/index.tsx` is on every page,
 * only a page that holds an element with a scroll entrance draws `AnimationRuntime`, and it draws nothing. Until it arrives
 * nothing is hidden (only the script writes a block's waiting state), so a slow connection shows the page, not a blank.
 */
export const AnimationRuntime = dynamic(() => import("./animation-runtime").then((module) => module.AnimationRuntime));

/** The plays the script starts (scroll, click, a load play after an entrance) in a chunk of their own: only a page that holds one draws `AnimationPlays`. */
export const AnimationPlays = dynamic(() => import("./animation-plays").then((module) => module.AnimationPlays));

/**
 * The FAQ's «Άνοιγμα όλων» button (RS-UI-C01) in a chunk of its own: only a site with «Εύκολη χρήση» on and a long list
 * of questions draws it. Its loader sits here, in a file every section page and service page already loads, because a
 * file of its own cost those pages more first-load script than the bundle budget has room for.
 */
export const AccordionOpenAll = dynamic(() => import("./accordion-open-all").then((module) => module.AccordionOpenAll));
