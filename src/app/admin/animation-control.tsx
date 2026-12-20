"use client";

import dynamic from "next/dynamic";
import { createContext, useContext, useId, useState } from "react";
import { ANIMATION_FIELD, GROUP_ORDER, groupsOf, shownPortraitAnimation, type PanelContext } from "@/lib/animation/edit";
import type { Animation, ComponentAnimations } from "@/lib/animation/schema";
import type { ComponentKind, GroupName } from "@/lib/animation/vocabulary";
import type { MotionLevel } from "@/lib/motion";
import type { SiteActions } from "@/lib/site-actions";
import { ui } from "@/lib/ui-text";
import { EFFECT_NAMES, GROUP_TITLES } from "./animation-labels";
import { requestAnimationReplay } from "./animation-replay";
import { fieldMeta } from "./field-kit";

/**
 * The «Κίνηση…» button of an owner and the panel it opens (RS-ANIM-05, design 10): what a section's settings, a freeform element, a part
 * of «Σύνθεση» and a site component kind each draw. The panel is large, so it is its own module, loaded when it is first opened
 * (`next/dynamic`); the button, the one-line summary and the site context are small and always here.
 */
const AnimationPanel = dynamic(() => import("./animation-panel").then((module) => module.AnimationPanel), {
  ssr: false,
  loading: () => <p className="field-desc">{ui("Φόρτωση…")}</p>,
});

/** What the panel needs of the site: its motion level (the defaults a field shows while it is absent) and its component kinds (what each element receives). */
export interface AnimationSite {
  level: MotionLevel | null;
  components: ComponentAnimations | undefined;
  /** The site's extra entrance time in ms (`theme.motion.enterExtra`), added to the default length an entrance shows; absent = none. */
  enterExtra?: number;
  /** Which of the site's actions lead somewhere: a box that links to a missing one is no host. Absent where the editor has no site (none then). */
  actions?: Pick<SiteActions, "call" | "book">;
}

export const AnimationSiteContext = createContext<AnimationSite>({ level: null, components: undefined });

export { ANIMATION_FIELD };

/** The one line under the title: the groups that have an effect, or what an element with none follows. */
export function animationSummary(value: Animation | undefined, receivesSite: boolean): string {
  const parts = GROUP_ORDER.flatMap((group) => {
    const stored = value?.[group] as { effect: string } | undefined;
    return stored ? [`${ui(GROUP_TITLES[group])}: ${ui(EFFECT_NAMES[group][stored.effect] ?? stored.effect)}`] : [];
  });
  if (parts.length > 0) return parts.join(" · ");
  return receivesSite ? ui("Δεν έχει δική του κίνηση: παίρνει όσα ορίζει ο ιστότοπος.") : ui("Δεν έχει δική του κίνηση: ακολουθεί το επίπεδο κίνησης του ιστότοπου.");
}

interface AnimationControlProps {
  /** The field's title («Κίνηση», «Κίνηση ενότητας», a kind's name), already in the interface language. */
  title: string;
  /** The button's words, already in the interface language (default «Κίνηση…»). */
  buttonLabel?: string;
  owner: PanelContext["owner"];
  /** The site kind a component default is for (`owner: "component"`). */
  kind?: ComponentKind;
  /** The site kind this element is of, when it is one: the site's defaults for it are shown as «Από τον ιστότοπο». */
  elementKind?: ComponentKind;
  firstSection?: boolean;
  /** The groups the field takes when it is narrower than its owner (`PanelContext.only`). */
  only?: readonly GroupName[];
  /** What is shown (stored, or an old preset as its mapped value). */
  value: Animation | undefined;
  /** The next value, or null to delete the key; called only after a change. */
  onChange: (next: Animation | null) => void;
  onReplay?: () => void;
  insideOffSection?: boolean;
  /** The element is a picture with no frame (`srcFrame: "free"`). */
  freeImage?: boolean;
  /** An image or an icon inside a pressable host (a button, a box that is a link); a freeform element never is. */
  hosted?: boolean;
  /** That host's own hover or play already moves the pictures and icons inside it. */
  hostMoves?: boolean;
  /** An icon part: with an animation of its own it gets none of the site's icon groups. */
  ownReplacesKind?: boolean;
  /** A line of its own under the title, in the interface language (what a site kind reaches). */
  description?: string;
}

/**
 * A spec form's `animation` field (the doctor hero's portrait): the entrance control bound to `path`, with its title and description from the
 * field's labels. Only the entrance group is offered; what is stored is shown only while the site would draw it (`shownPortraitAnimation`).
 */
export function AnimationField({ path, value, onChange }: { path: string; value: unknown; onChange: (next: Animation | null) => void }) {
  const meta = fieldMeta(path);
  return <AnimationControl title={meta.label} description={meta.description} owner="part" only={["enter"]} value={shownPortraitAnimation(value)} onChange={onChange} onReplay={() => requestAnimationReplay()} />;
}

export function AnimationControl({ title, buttonLabel, owner, kind, elementKind, firstSection, only, value, onChange, onReplay, insideOffSection, freeImage, hosted, hostMoves, ownReplacesKind, description }: AnimationControlProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const site = useContext(AnimationSiteContext);
  const siteDefault = owner === "component" || elementKind === undefined ? undefined : site.components?.[elementKind];
  const siteElement = elementKind === undefined ? undefined : { kind: elementKind, hosted, hostMoves, ownReplacesKind };
  const context: PanelContext = { owner, kind, level: site.level, ...(site.enterExtra ? { enterExtra: site.enterExtra } : {}), firstSection, only };
  const receivesSite = siteDefault !== undefined && groupsOf(context).some((group) => group !== "enter" && siteDefault[group as "hover" | "play" | "follow"] !== undefined);
  return (
    <div className="field admin-anim-control" data-field-path={owner === "section" ? ANIMATION_FIELD : undefined}>
      <span id={`${id}-title`} className="field-label">
        {title}
      </span>
      {description ? <p className="field-desc">{description}</p> : null}
      <p id={`${id}-summary`} className="field-desc">
        {animationSummary(value, receivesSite)}
      </p>
      <button type="button" className="button-ghost" data-animation-toggle="" aria-expanded={open} aria-controls={`${id}-panel`} aria-describedby={`${id}-summary`} onClick={() => setOpen(!open)}>
        {buttonLabel ?? ui("Κίνηση…")}
      </button>
      <div id={`${id}-panel`} hidden={!open}>
        {open ? <AnimationPanel context={context} value={value} siteDefault={siteDefault} siteElement={siteElement} onChange={onChange} onReplay={onReplay} insideOffSection={insideOffSection} freeImage={freeImage} /> : null}
      </div>
    </div>
  );
}
