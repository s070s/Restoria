"use client";

import { useState, type KeyboardEvent } from "react";

/**
 * Esc hides a tooltip that focus or hover has drawn, until focus leaves (WCAG 1.4.13, UXF2 V3-4): the button gets
 * `data-tip-hidden` and the CSS of `shell-styles.ts` draws no tip while it is set. Spread the result on the button.
 */
export function useTipDismiss() {
  const [hidden, setHidden] = useState(false);
  return {
    "data-tip-hidden": hidden ? "" : undefined,
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (event.key === "Escape") setHidden(true);
    },
    // Only leaving the button brings the tip back: a pointer passing over a focused button must not redraw a dismissed tip.
    onBlur: () => setHidden(false),
  };
}
