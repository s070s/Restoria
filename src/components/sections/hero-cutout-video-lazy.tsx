"use client";

import dynamic from "next/dynamic";

/**
 * The first screen's cut-out video in its own chunk (RS-UI-HERO-VIDEO), as `carousel-lazy.tsx` does for the carousel:
 * the hero sits in the section registry, so a static import would put the video's code into every section-built page.
 * The empty box is still server-rendered, and only a page with a video fetches the code.
 */
export const HeroCutoutVideoLazy = dynamic(() => import("./hero-cutout-video").then((module) => module.HeroCutoutVideo));
