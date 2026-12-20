"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { ui } from "@/lib/ui-text";
import { KitStyles } from "./kit-styles";
import { COPIED_LABEL, COPIED_MS } from "./labels";

/**
 * A small icon button that copies `value` (a read-only text such as a site's folder name). `name` is the already-shown
 * name of the value: the button's name is «Αντιγραφή: {name}». A browser that blocks the clipboard changes nothing: the
 * value stays selectable in its read-only box. The word «Αντιγράφηκε» is said to a screen reader only, in a status line.
 */
export function CopyValueButton({ value, name }: { value: string; name: string }) {
  const [copied, setCopied] = useState(false);
  const label = ui("Αντιγραφή: {name}", { name });
  const copy = () => {
    navigator.clipboard?.writeText(value).then(
      () => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), COPIED_MS);
      },
      () => {
        /* the value stays selectable in its read-only box */
      },
    );
  };
  return (
    <>
      <KitStyles />
      <button type="button" className="kit-icon-button kit-copy-button" aria-label={label} title={label} onClick={copy}>
        {copied ? <Check aria-hidden="true" size={16} /> : <Copy aria-hidden="true" size={16} />}
      </button>
      <span className="kit-visually-hidden" role="status">
        {copied ? ui(COPIED_LABEL) : ""}
      </span>
    </>
  );
}
