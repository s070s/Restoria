"use client";

import { useId, useMemo, useState } from "react";
import { editorLabels } from "@/lib/editor-labels.el";
import type { Content } from "@/lib/schema";
import { applySiteStyle, resolveSiteStyle, SITE_STYLE_LABELS, SITE_STYLES, type SiteStyle } from "@/lib/site-style";
import { ui } from "@/lib/ui-text";

/**
 * «Ύφος ιστότοπου» (RS-UI-STYLE): one list of the site's styles. Choosing another one only says how many sections would
 * change; «Εφαρμογή» then writes it as one step, which «Αναίρεση» takes back.
 */

const TEXTS = editorLabels["theme.siteStyle"];

/** How many sections a style would change, as one sentence. */
export function changedSentence(count: number): string {
  if (count === 0) return ui("Δεν αλλάζει καμία ενότητα.");
  if (count === 1) return ui("Θα αλλάξει η εμφάνιση 1 ενότητας.");
  return ui("Θα αλλάξει η εμφάνιση {count} ενοτήτων.", { count });
}

export function appliedNotice(style: SiteStyle): string {
  return ui("Εφαρμόστηκε το ύφος «{name}». Με «Αναίρεση» γυρίζετε όπως ήταν.", { name: ui(SITE_STYLE_LABELS[style]) });
}

/** The list's choice after a render: when the site's own style changed (apply, undo, redo) the choice follows it. */
export function choiceAfter(seen: SiteStyle, current: SiteStyle, chosen: SiteStyle): SiteStyle {
  return seen === current ? chosen : current;
}

export function SiteStylePicker({
  content,
  disabled,
  onApply,
  initial,
}: {
  content: Content;
  disabled: boolean;
  onApply: (next: Content, notice: string) => void;
  /** The style the list starts on; by default the site's own (a test starts it on another). */
  initial?: SiteStyle;
}) {
  const current = resolveSiteStyle(content.theme.siteStyle);
  const [chosen, setChosen] = useState<SiteStyle>(initial ?? current);
  // React's previous-value pattern: the list follows the site's style when it changes, e.g. after «Αναίρεση».
  const [seen, setSeen] = useState<SiteStyle>(current);
  if (seen !== current) {
    setSeen(current);
    setChosen(choiceAfter(seen, current, chosen));
  }
  const preview = useMemo(() => (chosen === current ? null : applySiteStyle(content, chosen)), [content, chosen, current]);
  const id = useId();
  const helpId = `${id}-help`;
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {ui(TEXTS.label)}
      </label>
      <p id={helpId} className="field-desc">
        {ui(TEXTS.description ?? "")}
      </p>
      <select
        id={id}
        className="field-input field-size-fit"
        aria-describedby={helpId}
        value={chosen}
        disabled={disabled}
        onChange={(e) => setChosen(resolveSiteStyle(e.target.value))}
      >
        {SITE_STYLES.map((style) => (
          <option key={style} value={style}>
            {ui(SITE_STYLE_LABELS[style])}
          </option>
        ))}
      </select>
      <p className="field-desc" role="status">
        {preview ? changedSentence(preview.changed) : null}
      </p>
      {preview ? (
        <button type="button" className="button-primary" disabled={disabled} onClick={() => onApply(preview.content, appliedNotice(chosen))}>
          {ui("Εφαρμογή")}
        </button>
      ) : null}
    </div>
  );
}
