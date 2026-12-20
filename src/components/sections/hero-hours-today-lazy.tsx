"use client";

import dynamic from "next/dynamic";

/**
 * The today's-hours line in its own chunk, like the carousel (`carousel-lazy.tsx`): the line is still server-rendered, and
 * only pages that draw an hours card fetch its code.
 */
export const HeroHoursTodayLazy = dynamic(() => import("./hero-hours-today").then((module) => module.HeroHoursToday));
