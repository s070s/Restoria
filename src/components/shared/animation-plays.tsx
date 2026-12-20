"use client";

import { useEffect } from "react";
import { releasePlays, scanPlays } from "@/components/shared/animation-runtime-play";

/**
 * The editor's preview announces each draw of the page with this event on `window` (`ANIMATION_EVENT` in `runtime-rules.ts`). Spelled
 * again here, and pinned by a test, so the two scripts share no module: a module both import is built into each chunk apart, and the
 * entrance script's chunk has no room for that (design rule 26).
 */
const ANIMATION_EVENT = "restoria:animations";

/**
 * The page's play script as a component (the logic is in `animation-runtime-play.ts`, which says what it does): drawn once, only on a
 * page that holds a play the script starts (a scroll play, a click play, a load play that waits for its element's entrance). It takes
 * the page's plays under the script when it mounts and again whenever the editor's preview announces a draw, and lets go of its
 * listeners when it leaves. It draws nothing, and it is a chunk of its own, apart from the entrance script's.
 */
export function AnimationPlays() {
  useEffect(() => {
    const scan = () => scanPlays(document.documentElement);
    scan();
    window.addEventListener(ANIMATION_EVENT, scan);
    return () => {
      window.removeEventListener(ANIMATION_EVENT, scan);
      releasePlays();
    };
  }, []);
  return null;
}
