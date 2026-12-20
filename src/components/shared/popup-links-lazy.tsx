"use client";

import dynamic from "next/dynamic";

/**
 * The pop-ups' opener in its own chunk (plan 42 audit item 7): `sections/index.tsx` is on every page, only a page with a pop-up
 * draws `PopupLinks`, and it draws nothing. A pop-up link clicked before the code arrives is not lost:
 * `PopupLinks` opens the pop-up the address names as soon as it runs (`openFromAddress`).
 */
export const PopupLinks = dynamic(() => import("./popup-links").then((module) => module.PopupLinks));
