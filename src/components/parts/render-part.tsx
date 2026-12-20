import type { ReactNode } from "react";
import { DefinitionForm } from "@/components/shared/definition-form-lazy";
import { NewsletterForm } from "@/components/shared/newsletter-form";
import { Reveal } from "@/components/shared/reveal";
import { listClassName, outerClasses } from "@/lib/parts/part-classes";
import type { BoxPart, ButtonPart, DividerPart, FormPart, IconPart, ImagePart, ListPart, MapPart, RichPart, SpacerPart, TextPart, VideoPart } from "@/lib/parts/schema";
import { joinClasses, LIST_EMPTY_CLASS, LIST_RESET_CLASS, ROW_ITEM_CLASS } from "@/lib/parts/style-classes";
import { renderButton, renderIcon } from "./action-parts";
import { presetBoxChildren, renderBox } from "./box-parts";
import { recipeDetailOf, recipeOf, textOf, type PartDrawers, type RenderContext } from "./context";
import { renderPart } from "./draw-part";
import { partMotion } from "./part-motion";
import { renderIsland } from "./island-parts";
import { renderAccordion, renderCarousel, renderGallery, renderTabs } from "./list-displays";
import { renderImage, renderMap, renderVideo } from "./media-parts";
import { renderDivider, renderSpacer } from "./plain-parts";
import { presetIslandBox, renderPresetCarousel } from "./preset-islands";
import { renderQuote } from "./review-parts";
import { renderRich, renderText } from "./text-parts";

/*
 * The part renderer (plan 42 phase 2): one plain render function per kind, all called inside the one
 * `PartsSection` component, so a section is one React component however deep its tree (its markup, ids and
 * hooks stay put when parts move). Each function draws only what it is given; a part with nothing to draw draws
 * nothing, never a crash. This file is every kind a section may draw (`ALL_PARTS`); the core that picks a part's
 * kind is `draw-part.tsx`, which a drawing of fewer kinds (the footer, `frame-drawing.tsx`) uses without this file.
 */

export { renderPart } from "./draw-part";

/** A list item holds the drawn copy, which fills it (cards of one row share one height). */
const LIST_ITEM_CLASS = "flex flex-col [&>*]:flex-1";
/** A list's display drawn: a carousel, an accordion, a gallery or tabs; null for a grid or a column. */
function displayedList(list: ListPart, context: RenderContext): ReactNode {
  switch (list.props.display) {
    case "carousel":
      return renderCarousel(list, context, renderPart);
    case "accordion":
      return renderAccordion(list, context, renderPart);
    case "gallery":
      return renderGallery(list, context);
    case "tabs":
      return renderTabs(list, context, renderPart);
    default:
      return null;
  }
}

/** The empty text of a list with nothing to draw, or nothing. */
function emptyList(list: ListPart): ReactNode {
  const empty = textOf(list.props.empty);
  return empty ? <p key={list.id} className={joinClasses(LIST_EMPTY_CLASS, outerClasses(list, "block"))}>{empty}</p> : null;
}

/**
 * «Λίστα»: one drawn copy of the template per item, as a real list, or in its display (`list-displays.tsx`); with
 * no item, its empty text (or nothing).
 */
function renderList(list: ListPart, context: RenderContext): ReactNode {
  const display = list.props.display ?? "grid";
  // A preset's list (the services' cards): its items drawn in the box its old section drew, not a `<ul>`.
  const recipe = recipeDetailOf(context, list.id);
  if (recipe && (display === "grid" || display === "stack")) return renderSectionBox({ id: list.id, kind: "box", children: list.children }, context, false);
  if (display !== "grid" && display !== "stack") return displayedList(list, context) ?? emptyList(list);
  const items = (list.children ?? []).map((child) => ({ child, node: renderPart(child, context) })).filter((item) => item.node !== null);
  if (items.length === 0) return emptyList(list);
  return (
    <ul key={list.id} className={joinClasses(LIST_RESET_CLASS, listClassName(list))}>
      {items.map(({ child, node }) => (
        <li key={child.id} className={LIST_ITEM_CLASS}>
          {node}
        </li>
      ))}
    </ul>
  );
}

/** «Φόρμα»: a `forms[]` entry, today's form (in its own chunk, loaded only where a form is shown). */
function renderForm(part: FormPart, context: RenderContext): ReactNode {
  const newsletter = recipeDetailOf(context, part.id)?.newsletter;
  // A preset's newsletter form: the footer's client island itself, with the section's texts.
  if (newsletter) {
    return <NewsletterForm key={part.id} consentText={newsletter.consentText} successMessage={newsletter.successMessage} turnstileSiteKey={context.data.turnstileSiteKey} />;
  }
  const definition = context.data.formDefinition(part.props.formId);
  if (!definition) return null;
  const consentText = textOf(part.props.consentText) || undefined;
  const disabledNotice = textOf(part.props.disabledNotice) || undefined;
  return (
    <div key={part.id} className={recipeOf(context, part.id) ?? (outerClasses(part, "block") || undefined)}>
      <DefinitionForm
        definition={definition}
        locale={context.data.locale}
        turnstileSiteKey={context.data.turnstileSiteKey}
        deliveryEnabled={context.data.deliveryEnabled}
        contactEmail={context.data.contactEmail}
        contactPhone={context.data.contactPhone}
        consentText={consentText}
        disabledNotice={disabledNotice}
        errorTexts={context.formErrors}
        // The section's h1 is drawn above the form: its error summary is the next level down.
        {...(context.page.h1Drawn ? { summaryHeading: "h2" as const } : {})}
        {...(context.data.easyUse ? { easyUse: true } : {})}
      />
    </div>
  );
}

/**
 * A section's box: a named client island (the Cal.com slot) or a carousel draws itself; a fade-in (`Reveal`, client code
 * that loads only on a page that has one) wraps the box, or is a preset's box itself; today's lightbox or a picture's
 * open button goes around a preset box's children (`presetIslandBox`); any other box is `renderBox`'s.
 */
function renderSectionBox(box: BoxPart, context: RenderContext, isRoot: boolean): ReactNode {
  const recipe = recipeDetailOf(context, box.id);
  if (recipe?.island) return renderIsland(recipe.island, box.id, context);
  if (recipe?.carousel) return renderPresetCarousel(box, recipe.carousel, recipe.className, context, renderPart);
  // A preset's fade-in block: today's `Reveal` itself is the box (no element inside it), unless an island wraps it.
  if (recipe?.tag === "reveal") {
    const children = presetBoxChildren(box, recipe, context);
    const island = presetIslandBox(box, recipe, children);
    if (island !== undefined) return island;
    return (
      <Reveal key={box.id} className={recipe.className || undefined} as={recipe.revealAs} delay={recipe.delay} dataEl={recipe.dataEl}>
        {children}
      </Reveal>
    );
  }
  const drawn = renderBox(box, context, isRoot, presetIslandBox);
  // «Εμφάνιση κατά την κύλιση» on a box the user built: its stored `reveal`, or an `animation` equal to it (`partMotion`).
  if (recipe || !partMotion(box, context.data, { owner: "box" }).reveal) return drawn;
  return <Reveal key={box.id}>{drawn}</Reveal>;
}

/**
 * «Εικόνα»: `renderImage`'s picture, inside a `Reveal` when the image asks for «Εφέ εμφάνισης: Σταδιακά» (its stored `reveal`, or an
 * `animation` equal to it): the setting was offered and stored for an image but never drawn (design 0.18), and is drawn like a
 * box's now. A preset's own picture has no such setting. The options are the ones `renderImage` reads, so both agree on the part.
 */
function renderSectionImage(part: ImagePart, context: RenderContext): ReactNode {
  const drawn = renderImage(part, context);
  if (drawn === null || recipeDetailOf(context, part.id)) return drawn;
  const motion = partMotion(part, context.data, { owner: "image", kind: "image", hosted: context.host !== undefined, hostMoves: context.host?.moves });
  // In a row the picture was a row item (`ROW_ITEM_CLASS`, on its `<img>`): the block around it takes that place now.
  return motion.reveal ? <Reveal key={part.id} className={context.inRow ? ROW_ITEM_CLASS : undefined}>{drawn}</Reveal> : drawn;
}

/** A section's text: a review's quote is today's folding quote island; any other text is `renderText`'s. */
function renderSectionText(part: TextPart, context: RenderContext, titleBefore: boolean): ReactNode {
  const quote = recipeDetailOf(context, part.id)?.quote;
  if (quote) return renderQuote(part.id, textOf(part.props.text), quote);
  return renderText(part, context, titleBefore);
}

/*
 * Every kind a section may draw. `renderPart` hands each function only parts of its own kind, hence the casts. A
 * `use` part is replaced by its component before drawing (`resolvePartTree`); one left over draws nothing.
 */
export const ALL_PARTS: PartDrawers = {
  box: (part, context, isRoot) => renderSectionBox(part as BoxPart, context, isRoot),
  text: (part, context, _isRoot, titleBefore) => renderSectionText(part as TextPart, context, titleBefore),
  rich: (part, context) => renderRich(part as RichPart, context),
  image: (part, context) => renderSectionImage(part as ImagePart, context),
  button: (part, context) => renderButton(part as ButtonPart, context),
  icon: (part, context) => renderIcon(part as IconPart, context),
  list: (part, context) => renderList(part as ListPart, context),
  video: (part, context) => renderVideo(part as VideoPart, context),
  map: (part, context) => renderMap(part as MapPart, context),
  form: (part, context) => renderForm(part as FormPart, context),
  divider: (part, context) => renderDivider(part as DividerPart, context),
  spacer: (part) => renderSpacer(part as SpacerPart),
};
