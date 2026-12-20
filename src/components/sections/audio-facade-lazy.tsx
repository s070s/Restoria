"use client";

import dynamic from "next/dynamic";

/**
 * The audio facade (DRK1112, «Αναπαραγωγή στη σελίδα») in its own chunk: only a page that shows a player fetches its code,
 * so the public pages stay inside the bundle budget. Still server-rendered exactly as before (see `mobile-tab-bar-lazy.tsx`).
 */
export const AudioFacade = dynamic(() => import("./audio-facade").then((module) => module.AudioFacade));
