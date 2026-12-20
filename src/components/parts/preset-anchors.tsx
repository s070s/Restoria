import { Phone } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { ActionLink } from "@/components/shared/action-link";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { hostAttributes } from "@/lib/animation/resolve";
import { isSitePath, localizedHref } from "@/lib/localized-href";
import type { PresetAnchor, Recipe } from "@/lib/parts/recipes";
import type { ButtonPart } from "@/lib/parts/schema";
import { textOf, type RenderContext } from "./context";
import { iconMotion, motionProps, partMotion } from "./part-motion";

/*
 * The buttons and links of wave D's presets (plan 42 phase 3), drawn exactly as their old sections drew them: the
 * hero's booking buttons and freeform's buttons and links. Their addresses were already made safe by the section.
 */

/**
 * Freeform's link: a site path goes through the locale-aware `Link`, so `/contact` opens the page in the reader's
 * language and a typed `/el/contact` is not prefixed twice (`localizedHref`, audit 38 BUILD-02); an http(s), mailto,
 * tel or `#…` link stays a plain anchor in the same tab.
 */
function localeLink(href: string, className: string, children: ReactNode, extra: Record<string, unknown>): ReactNode {
  if (!isSitePath(href)) {
    return (
      <a href={href} className={className} {...extra}>
        {children}
      </a>
    );
  }
  return (
    <Link href={localizedHref(href)} className={className} {...extra}>
      {children}
    </Link>
  );
}

/**
 * The link itself, inside a `Button` (which then gives it its class) or carrying the class alone. Inside a `Button`
 * it has no `className` of its own at all: `Button` then adds its class after the link's attributes, as before.
 * `extra`: the animation setting's attributes (none for a site that sets no animation).
 */
function anchorOf(anchor: PresetAnchor, href: string, className: string | undefined, children: ReactNode, extra: Record<string, unknown>): ReactNode {
  const classAttribute = className === undefined ? {} : { className };
  switch (anchor) {
    case "action":
      return (
        <ActionLink href={href} external={false} {...classAttribute} {...extra}>
          {children}
        </ActionLink>
      );
    case "new-tab":
      return (
        <ActionLink href={href} external {...classAttribute} {...extra}>
          {children}
        </ActionLink>
      );
    case "plain":
      return (
        <a href={href} {...classAttribute} {...extra}>
          {children}
        </a>
      );
    case "locale-link":
      return localeLink(href, className ?? "", children, extra);
  }
}

/** A preset anchor is button-like when it is drawn as a `Button` or carries the level's `m-button` hook (4.3). */
function isButtonLike(recipe: Recipe): boolean {
  return recipe.buttonVariant !== undefined || recipe.className.split(/\s+/).includes("m-button");
}

/** A preset's button or link: its label (after the phone glyph, for the hero's Call button) at its section's address. */
export function presetAnchor(part: ButtonPart, recipe: Recipe, anchor: PresetAnchor, context: RenderContext): ReactNode {
  const target = part.props.target;
  if (!("type" in target) || target.type !== "link") return null;
  const label = textOf(part.props.label);
  // The button kind and its host (4.3): a button-like anchor is the host of its icon, and carries the site's button defaults.
  const buttonLike = isButtonLike(recipe);
  const motion = partMotion(part, context.data, { kind: buttonLike ? "button" : undefined, className: recipe.className });
  const extra = { ...(buttonLike ? hostAttributes(context.data) : {}), ...motionProps(motion.output) };
  const inside: RenderContext = buttonLike ? { ...context, host: { moves: motion.movesInside } } : context;
  const children = recipe.phoneIcon ? [<Phone key="icon" aria-hidden="true" {...iconMotion(inside)} />, label] : label;
  if (!recipe.buttonVariant) return <Fragment key={part.id}>{anchorOf(anchor, target.href, recipe.className, children, extra)}</Fragment>;
  return (
    <Button key={part.id} asChild variant={recipe.buttonVariant} className={recipe.className}>
      {anchorOf(anchor, target.href, undefined, children, extra)}
    </Button>
  );
}
