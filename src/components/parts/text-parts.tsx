import { Fragment, type ReactNode } from "react";
import { ActionLink } from "@/components/shared/action-link";
import { RichText } from "@/components/shared/rich-text";
import { Link } from "@/i18n/navigation";
import { childHeading } from "@/lib/heading-level";
import { richClassName, textClassName } from "@/lib/parts/part-classes";
import { TEXT_TAGS, type Recipe, type RecipeTag, type RichRecipe, type TextTag } from "@/lib/parts/recipes";
import type { RichPart, TextPart } from "@/lib/parts/schema";
import { STRETCHED_LINK_CLASS } from "@/lib/parts/style-classes";
import { splitParagraphs } from "@/lib/service-pages";
import { headingTag, recipeDetailOf, textOf, type RenderContext } from "./context";
import { pageLink } from "./preset-markup";

/** The words of a text, inside the clickable box's link when it is the box's first text (one tab stop, one name). */
function linkedWords(words: string, context: RenderContext): ReactNode {
  const link = context.link;
  if (!link || link.used) return words;
  link.used = true;
  // A preset card's title link: the old section's own class and link.
  if (link.page) return pageLink(link.href, { className: link.className }, words);
  return (
    <ActionLink href={link.href} external={link.external} className={STRETCHED_LINK_CLASS}>
      {words}
    </ActionLink>
  );
}

/**
 * An element's attributes, role and class from a preset's recipe, in the old markup's order (`Recipe.attributes`):
 * the attributes, then the role, then the class; a `className` key among the attributes keeps the class at its place
 * instead. Here, not in `context.ts`: a client list display imports that file.
 */
export function elementAttributes(className: string | undefined, recipe: Recipe | undefined): Record<string, string | boolean | undefined> {
  const attributes = recipe?.attributes ?? {};
  if (Object.hasOwn(attributes, "className")) return { role: recipe?.role, ...attributes, className };
  return { ...attributes, role: recipe?.role, className };
}

/** The element of a text that is not a heading: `<p>`, or the one a preset's recipe names. */
function textTag(tag: RecipeTag | undefined): TextTag | "p" {
  return (TEXT_TAGS as readonly unknown[]).includes(tag) ? (tag as TextTag) : "p";
}

/**
 * «Κείμενο»: a title or subtitle is a heading whose level comes from its place (`headingTag`, §2.5); a kicker, a
 * paragraph or a small text is a `<p>`. An empty text draws nothing. A preset's part (with a recipe) draws as given:
 * its preset already left out what the old section left out, and a blank the old section drew stays drawn.
 */
export function renderText(part: TextPart, context: RenderContext, titleBefore: boolean): ReactNode {
  const words = textOf(part.props.text);
  const recipe = recipeDetailOf(context, part.id);
  if (!recipe && words.trim() === "") return null;
  // Words the old section drew with no element of their own (a label before its value, a separator).
  if (recipe?.tag === "fragment") return <Fragment key={part.id}>{words}</Fragment>;
  const role = part.props.role ?? "paragraph";
  // An empty recipe class draws no `class` at all (an old `<span>` that had none).
  const className = recipe ? recipe.className || undefined : textClassName(part, context.onAccent);
  const content = linkedWords(words, context);
  const attributes = elementAttributes(className, recipe);
  if (role === "title" || role === "subtitle") {
    const Heading = recipe?.level ?? headingTag(role, context, titleBefore);
    return (
      <Heading key={part.id} {...attributes}>
        {content}
      </Heading>
    );
  }
  // A preset's page link (the footer's legal row): the site's `Link`, which adds the locale. Never prefetched: the
  // footer is on every page, and its pages' data is fetched only when the visitor follows a link (plan 45, C7).
  if (recipe?.tag === "link") {
    const href = recipe.attributes?.href;
    return (
      <Link key={part.id} href={typeof href === "string" ? href : "/"} prefetch={false} {...attributes}>
        {content}
      </Link>
    );
  }
  // A preset's text the old section drew as another element (a step's number, a table cell).
  const Paragraph = textTag(recipe?.tag);
  return (
    <Paragraph key={part.id} scope={recipe?.scope} {...attributes}>
      {content}
    </Paragraph>
  );
}

/** A link inside a clickable box's rich text sits above the box's stretched link (a button does too); a preset keeps its old markup. */
const RAISED_LINK_CLASS = "relative z-10";

/** A rich text's own look: the parts' plain one, unless a preset's recipe gives the old section's. */
const PLAIN_RICH: RichRecipe = { paragraphClassName: "leading-relaxed", listClassName: "leading-relaxed" };

/** «Πλούσιο κείμενο»: today's `RichText`, its sub-headings one level under the titles around it. */
export function renderRich(part: RichPart, context: RenderContext): ReactNode {
  const recipe = recipeDetailOf(context, part.id);
  const look = recipe?.rich ?? PLAIN_RICH;
  const text = textOf(part.props.text);
  const paragraphs = look.paragraphs ? look.paragraphs(text) : splitParagraphs(text);
  if (paragraphs.length === 0) return null;
  const drawn = (
    <RichText
      key={part.id}
      paragraphs={paragraphs}
      paragraphClassName={look.paragraphClassName}
      listClassName={look.listClassName}
      subheadingClassName={look.subheadingClassName}
      linkClassName={context.link && !recipe ? RAISED_LINK_CLASS : undefined}
      subheadingAs={look.subheadingLevel ?? childHeading(context.level)}
    />
  );
  if (look.bare) return drawn;
  return (
    <div key={part.id} className={recipe?.className ?? richClassName(part, context.onAccent)}>
      {drawn}
    </div>
  );
}
