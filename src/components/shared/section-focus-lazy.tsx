"use client";

import dynamic from "next/dynamic";

const SectionFocusScript = dynamic(() => import("./section-focus").then((module) => module.SectionFocus));

/**
 * The block focus script in its own chunk (the `animation-runtime-lazy.tsx` pattern): `sections/index.tsx` is on every page,
 * only a page of a site that sets `theme.sections.focus` draws `SectionFocus`, and the script draws nothing; where
 * scroll-driven animations are missing every block is sharp until the script arrives. The `<noscript>` style that keeps every block sharp
 * for a visitor without JavaScript (`FOCUS_NOSCRIPT_CSS`) is drawn next to it by `sections/index.tsx`, so its long selector never ships in
 * client code (the stylesheet's focus rules apply from the first paint, so the script's arrival changes nothing on screen).
 */
export function SectionFocus() {
  return <SectionFocusScript />;
}
