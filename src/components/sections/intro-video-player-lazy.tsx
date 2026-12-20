"use client";

import dynamic from "next/dynamic";

/**
 * The intro video player in its own chunk, like the carousel (`carousel-lazy.tsx`): the "video" part sits in the parts
 * renderer, which every section-built page imports, so a static import put the player into the first load of every
 * page, video or not. The poster and the play button are still server-rendered, and only a page with this player
 * fetches its code.
 */
export const IntroVideoPlayer = dynamic(() => import("./intro-video-player").then((module) => module.IntroVideoPlayer));
