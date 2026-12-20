"use client";

import type { ReactElement } from "react";
import { useTipDismiss } from "../shell/use-tip-dismiss";
import { KeyCaps } from "./key-caps";
import { KitStyles } from "./kit-styles";


export interface TooltipProps {
  /** Already shown text (callers pass `ui(…)`). */
  label: string;
  /** A `shortcutLabel`, drawn as key caps at the right of the label. */
  shortcut?: string;
  children: ReactElement;
}

/**
 * A dark one-line tooltip for an icon-only button: its name and, when it has one, its shortcut as key caps. It appears
 * after `TOOLTIP_DELAY_MS` of hover and at once on keyboard focus; Esc hides it until focus leaves (`useTipDismiss`).
 * The bubble is `aria-hidden`: the button keeps its own `aria-label` and `aria-keyshortcuts`, so nothing is read twice,
 * and nothing clickable ever goes inside the bubble.
 */
export function Tooltip({ label, shortcut, children }: TooltipProps) {
  return (
    <span className="kit-tip-anchor" {...useTipDismiss()}>
      <KitStyles />
      {children}
      <span className="kit-tooltip" aria-hidden="true">
        {label}
        {shortcut ? <KeyCaps shortcut={shortcut} /> : null}
      </span>
    </span>
  );
}
