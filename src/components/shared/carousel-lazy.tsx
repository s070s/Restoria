"use client";

import dynamic from "next/dynamic";

/**
 * The shared `Carousel` in its own chunk (plan 36 task 5). The reviews strip and the photo gallery sit in the
 * section registry, which every section-built page imports, so a static import put the carousel into the first
 * load of every page, carousel or not. Through `next/dynamic` the slides are still server-rendered exactly as
 * before, and only pages that draw a carousel fetch its code.
 */
export const Carousel = dynamic(() => import("./carousel").then((module) => module.Carousel));
