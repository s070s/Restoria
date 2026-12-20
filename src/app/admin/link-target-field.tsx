"use client";

import { useState } from "react";
import { EXTERNAL_LINK, linkChoice, type PageLinkOption } from "@/lib/freeform-values";
import { ui } from "@/lib/ui-text";
import { fieldSizeClass } from "./field-size";
import { FieldShell, TextField } from "./field-kit";

/**
 * Where a button or link leads: a page of the site picked from the list, or «Εξωτερικός σύνδεσμος» with the
 * address typed in the text field below (https://, mailto:, tel: or #…), which warns when the site would drop it. A
 * stored address that is no page of the list opens on «Εξωτερικός σύνδεσμος», showing it.
 *
 * One widget for both users: the freeform elements' buttons and links (the defaults below, `animations-behaviors.tsx`)
 * and a section's own button field (`PageLinkField`, the intro video's «Διεύθυνση κουμπιού», plan 40), which names
 * its own label path as `targetPath`. The typed address is always «Διεύθυνση» (`ADDRESS_PATH`), whose description is
 * about any button's address.
 */

/** The label path of the picker of a freeform element (`editor-labels.el.ts`: «Προορισμός»). */
const FREEFORM_TARGET_PATH = "elements.props.target";

/** The label path of the typed address, whoever asks (`editor-labels.el.ts`: «Διεύθυνση»); its last part, `href`, is what makes the field warn. */
export const ADDRESS_PATH = "elements.props.href";

export function LinkTargetField({
  href,
  pages,
  onChange,
  targetPath = FREEFORM_TARGET_PATH,
}: {
  href: string;
  pages: readonly PageLinkOption[];
  onChange: (next: string) => void;
  /** The picker's own label path (`FREEFORM_TARGET_PATH` for a freeform element). */
  targetPath?: string;
}) {
  const stored = linkChoice(href, pages);
  // «Εξωτερικός σύνδεσμος» chosen while the address is still empty: the text field shows before anything is typed.
  const [typing, setTyping] = useState(false);
  const choice = stored === "" && typing ? EXTERNAL_LINK : stored;

  function choose(next: string) {
    setTyping(next === EXTERNAL_LINK);
    if (next === EXTERNAL_LINK) {
      // Leaving a page for a typed address: start from an empty one rather than the page's path.
      if (stored !== EXTERNAL_LINK) onChange("");
      return;
    }
    onChange(next);
  }

  return (
    <>
      <FieldShell path={targetPath}>
        {(ids) => (
          <select
            id={ids.id}
            aria-describedby={ids.describedBy}
            className={`field-input ${fieldSizeClass(targetPath, "select")}`}
            value={choice}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">{ui("— καμία —")}</option>
            {pages.map((page) => (
              <option key={page.value} value={page.value}>
                {page.label}
              </option>
            ))}
            <option value={EXTERNAL_LINK}>{ui("Εξωτερικός σύνδεσμος")}</option>
          </select>
        )}
      </FieldShell>
      {choice === EXTERNAL_LINK ? <TextField path={ADDRESS_PATH} value={href} onChange={onChange} /> : null}
    </>
  );
}
