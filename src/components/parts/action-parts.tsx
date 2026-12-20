/* eslint-disable @next/next/no-img-element -- an icon picture is a small library file drawn at icon size; the site's
   picture primitive (`ResponsiveImage`) is for photos. */
import {
  Activity,
  ArrowRight,
  Award,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  Globe,
  GraduationCap,
  Heart,
  House,
  Info,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Star,
  Stethoscope,
  User,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Fragment, type ComponentType, type ReactNode, type SVGProps } from "react";
import { ActionLink } from "@/components/shared/action-link";
import { DoctorAnytimeIcon, GoogleIcon } from "@/components/shared/social-icons";
import { Button } from "@/components/ui/button";
import { hostAttributes } from "@/lib/animation/resolve";
import { aroundClasses, buttonClassName, displayClasses } from "@/lib/parts/part-classes";
import type { PresetGlyph, Recipe } from "@/lib/parts/recipes";
import type { ButtonPart, IconPart } from "@/lib/parts/schema";
import { BUTTON_CLASS, BUTTON_VARIANT, ICON_CLASS, joinClasses, ON_ACCENT_BUTTON_CLASS, TEXT_COLOR } from "@/lib/parts/style-classes";
import type { PartIcon } from "@/lib/parts/tokens";
import { recipeDetailOf, recipeOf, targetLink, textOf, type RenderContext } from "./context";
import { iconMotion, motionProps, partMotion } from "./part-motion";
import { pageLink } from "./preset-markup";
import { presetAnchor } from "./preset-anchors";
import { renderStars } from "./review-parts";

/** The parts' short icon list (`PART_ICONS`), imported one by one so a page carries only these. */
const ICONS: Record<PartIcon, LucideIcon> = {
  "lucide:phone": Phone,
  "lucide:mail": Mail,
  "lucide:map-pin": MapPin,
  "lucide:calendar-days": CalendarDays,
  "lucide:clock": Clock,
  "lucide:star": Star,
  "lucide:check": Check,
  "lucide:heart": Heart,
  "lucide:stethoscope": Stethoscope,
  "lucide:user": User,
  "lucide:users": Users,
  "lucide:shield-check": ShieldCheck,
  "lucide:award": Award,
  "lucide:graduation-cap": GraduationCap,
  "lucide:info": Info,
  "lucide:arrow-right": ArrowRight,
  "lucide:message-circle": MessageCircle,
  "lucide:globe": Globe,
  "lucide:house": House,
  "lucide:activity": Activity,
};

/**
 * One icon: of the short list, or a picture of the media library (a service's icon). Decorative (`aria-hidden`,
 * empty alt) unless it carries a label of its own, which a screen reader then reads. `kind`: the site's icon kind applies
 * (false for an icon part that stores an animation of its own: its own value is drawn on the part's element).
 */
function iconGlyph(icon: unknown, label: string, className: string, context: RenderContext, kind = true): ReactNode {
  if (typeof icon !== "string") return null;
  const Glyph = Object.hasOwn(ICONS, icon) ? ICONS[icon as PartIcon] : null;
  const motion = kind ? iconMotion(context) : {};
  if (Glyph) {
    // No class of its own = the icon set's classes alone (a preset draws today's icons byte for byte).
    const glyphClass = className || undefined;
    return label ? <Glyph role="img" aria-label={label} className={glyphClass} {...motion} /> : <Glyph aria-hidden="true" className={glyphClass} {...motion} />;
  }
  const url = context.data.mediaUrl(icon);
  return url ? <img src={url} alt={label} loading="lazy" decoding="async" className={joinClasses(className, "object-contain")} {...motion} /> : null;
}

/** The old sections' own glyphs a preset's icon may draw (`PresetGlyph`). */
const PRESET_GLYPHS: Record<PresetGlyph, ComponentType<SVGProps<SVGSVGElement>>> = {
  "external-link": ExternalLink,
  doctoranytime: DoctorAnytimeIcon,
  google: GoogleIcon,
  "arrow-right": ArrowRight,
  "chevron-right": ChevronRight,
  "chevron-down": ChevronDown,
};

/** A preset's glyph alone, with its old section's exact attributes (a decorative one says so; the mark did not). */
function presetGlyph(id: string, glyph: PresetGlyph, recipe: Recipe, context: RenderContext): ReactNode {
  const Glyph = PRESET_GLYPHS[glyph];
  const motion = iconMotion(context);
  if (recipe.glyphHidden) return <Glyph key={id} className={recipe.className} aria-hidden="true" {...motion} />;
  return <Glyph key={id} className={recipe.className} {...motion} />;
}

/** «Εικονίδιο». */
export function renderIcon(part: IconPart, context: RenderContext): ReactNode {
  const recipe = recipeDetailOf(context, part.id);
  if (recipe?.glyph) return presetGlyph(part.id, recipe.glyph, recipe, context);
  if (recipe?.stars !== undefined) return renderStars(part.id, recipe.stars, recipe.className, iconMotion(context), recipe.starsLabel);
  const color = context.onAccent ? "" : TEXT_COLOR[part.style?.textColor ?? "auto"];
  // An icon part with an animation of its own draws it on its element; without one it is an icon of the site's kind inside a host.
  const motion = partMotion(part, context.data);
  const glyph = iconGlyph(part.props.icon, textOf(part.props.label), recipe?.className ?? joinClasses(ICON_CLASS, color), context, motion.output === null);
  if (!glyph) return null;
  // A preset's icon the old section drew as the glyph alone (a checklist's check mark).
  if (recipe?.tag === "fragment") return <Fragment key={part.id}>{glyph}</Fragment>;
  return (
    <span key={part.id} className={joinClasses(displayClasses(part, "inline-flex") || "inline-flex", aroundClasses(part))} {...motionProps(motion.output)}>
      {glyph}
    </span>
  );
}

/**
 * A preset's button to a page of this site, as the services' «all services» link was drawn: the label, then its icon,
 * in a `Link` never prefetched.
 */
function presetPageButton(part: ButtonPart, recipe: Recipe, context: RenderContext): ReactNode {
  const target = part.props.target;
  if (!("type" in target) || target.type !== "link") return null;
  const look = part.props.look ?? "primary";
  const { extra, inside } = buttonMotion(part, context, recipe.className);
  const words = (
    <>
      {textOf(part.props.label)}
      {iconGlyph(part.props.icon, "", "", inside)}
    </>
  );
  return (
    <Button key={part.id} asChild variant={BUTTON_VARIANT[look]} className={recipe.className}>
      {pageLink(target.href, { ariaLabel: recipe.ariaLabel }, words, undefined, extra)}
    </Button>
  );
}

/**
 * A button is of the site's button kind and the host of its icon (4.3): the attributes for its link, and the context its icon is drawn
 * with. Nothing is added for a site that sets no animation.
 */
function buttonMotion(part: ButtonPart, context: RenderContext, className?: string): { extra: Record<string, unknown>; inside: RenderContext } {
  const motion = partMotion(part, context.data, { kind: "button", className });
  return { extra: { ...hostAttributes(context.data), ...motionProps(motion.output) }, inside: { ...context, host: { moves: motion.movesInside } } };
}

/**
 * «Κουμπί»: today's `Button` look around `ActionLink` (another site in a new tab, a site page with its locale), at
 * least 44 px high. A button that leads nowhere is not drawn. Inside a clickable box it sits above the box's link.
 */
export function renderButton(part: ButtonPart, context: RenderContext): ReactNode {
  const presetRecipe = recipeDetailOf(context, part.id);
  if (presetRecipe?.pageLink) return presetPageButton(part, presetRecipe, context);
  // A preset's button or link with its old section's own link (wave D: the hero's booking buttons, freeform's).
  if (presetRecipe?.anchor) return presetAnchor(part, presetRecipe, presetRecipe.anchor, context);
  const link = targetLink(part.props.target, context.data);
  const label = textOf(part.props.label);
  const recipe = recipeOf(context, part.id);
  // A preset's button (with a recipe) keeps a blank label the old section drew.
  if (!link || (recipe === undefined && label.trim() === "")) return null;
  const look = part.props.look ?? "primary";
  const className = recipe ?? joinClasses(BUTTON_CLASS[look], context.onAccent && ON_ACCENT_BUTTON_CLASS[look], buttonClassName(part), context.link && "relative z-10");
  const { extra, inside } = buttonMotion(part, context, className);
  return (
    <Button key={part.id} asChild variant={BUTTON_VARIANT[look]} className={className}>
      <ActionLink href={link.href} external={link.external} aria-label={presetRecipe?.ariaLabel} {...extra}>
        {iconGlyph(part.props.icon, "", "", inside)}
        {label}
      </ActionLink>
    </Button>
  );
}
