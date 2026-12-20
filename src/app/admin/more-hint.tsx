"use client";

import { useId, useState } from "react";
import type { LookHint } from "@/lib/section-look-hints";
import { ui } from "@/lib/ui-text";

/**
 * A hint's short line and, when it has one, its rest behind «Περισσότερα» (UXF-34): a real button with `aria-expanded`
 * and `aria-controls`; the rest stays in the page, hidden, until it is opened. Phrasing content only, so it can sit
 * inside the `<p>` of a field's hint. Not a live region: the button's own state says what changed.
 *
 * `about` names the control the hint belongs to, so the button's name is «Περισσότερα: <control>» (it starts with the
 * visible word) and a screen-reader list of buttons does not hold a dozen identical «Περισσότερα».
 *
 * `shortId` gives the short line an id of its own, so a control can be described by that line alone and not also by
 * the button's name (UXF-34 review L8).
 */
export function MoreHint({ hint, about, shortId }: { hint: LookHint; about: string; shortId?: string }) {
  const restId = useId();
  const [open, setOpen] = useState(false);
  return (
    <>
      <span id={shortId}>{ui(hint.short)}</span>
      {hint.more === undefined ? null : (
        <>
          {" "}
          <button
            type="button"
            className="button-ghost"
            aria-label={`${ui("Περισσότερα")}: ${about}`}
            aria-expanded={open}
            aria-controls={restId}
            onClick={() => setOpen((wasOpen) => !wasOpen)}
          >
            {ui("Περισσότερα")}
          </button>
          <span id={restId} hidden={!open}>
            {" "}
            {ui(hint.more)}
          </span>
        </>
      )}
    </>
  );
}
