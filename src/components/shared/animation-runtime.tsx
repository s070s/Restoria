"use client";

import { useEffect } from "react";
import { ended, release, replay, scan } from "@/components/shared/animation-runtime-core";
import { ANIMATION_EVENT } from "@/lib/animation/runtime-rules";

/**
 * The page's entrance script as a component (the logic is in `animation-runtime-core.ts`, which says what it does): it registers the
 * page's scroll entrances when it mounts and again whenever the editor's preview announces a draw (or asks for a replay), and lets
 * go of everything when it leaves. It draws nothing. Kept apart from the logic so the chunk holds only what the page uses.
 */
export function AnimationRuntime() {
  useEffect(() => {
    scan(document.documentElement);
    const onAnimations = (event: Event) => {
      const target = (event as CustomEvent<{ replay?: Element } | null>).detail?.replay;
      if (target) replay(target);
      else scan(document.documentElement);
    };
    window.addEventListener(ANIMATION_EVENT, onAnimations);
    document.addEventListener("animationend", ended);
    return () => {
      window.removeEventListener(ANIMATION_EVENT, onAnimations);
      document.removeEventListener("animationend", ended);
      release();
    };
  }, []);
  return null;
}
