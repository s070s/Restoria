"use client";

import dynamic from "next/dynamic";

/**
 * `PartsTabs` in its own chunk, like the carousel (`carousel-lazy.tsx`): the «Σύνθεση» section sits in the section
 * registry, which every section-built page imports, so a static import would put the tabs' code into the first
 * load of every page. Through `next/dynamic` the tabs are still server-rendered, and only a page that shows them
 * fetches their code.
 */
export const PartsTabs = dynamic(() => import("./parts-tabs").then((module) => module.PartsTabs));
