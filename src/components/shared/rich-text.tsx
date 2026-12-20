import { useTranslations } from "next-intl";
import { ActionLink } from "@/components/shared/action-link";
import type { HeadingTag } from "@/lib/heading-level";
import { parseRichParagraph, plainParagraphText, type RichInline } from "@/lib/rich-text";

/** Plan 41's bullet look, now every list's: the marks in the accent colour. */
const BULLETS_CLASS = "list-disc space-y-2 ps-6 marker:text-gold";
const NUMBERED_CLASS = "list-decimal space-y-2 ps-6 marker:text-gold";
/** A link inside a text: the accent colour, underlined so it does not rely on colour alone. */
const LINK_CLASS = "text-gold underline underline-offset-4 transition-colors hover:text-foreground";
const SUBHEADING_CLASS = "font-display text-xl text-foreground md:text-2xl";
/**
 * Bold: 600, so it stands out from a light body font too (300 or 400; the browser's own `bolder` made 300 into a
 * barely visible 400). Italic stays the browser's italic.
 */
const BOLD_CLASS = "font-semibold";
/** The note («Πληροφορία», RS-UI-C02): a calm box with the accent colour down its start edge. */
const NOTE_CLASS = "rounded-e-lg border-s-4 border-gold bg-surface px-4 py-3 text-foreground";

/** A paragraph's classes: one for all, or one per paragraph (the bio keeps line breaks only where it has one). */
type ParagraphClass = string | ((paragraph: string) => string | undefined);

interface RichTextProps {
  /** The text already split into paragraphs, the way the place always split it (`splitParagraphs`, …). */
  paragraphs: readonly string[];
  paragraphClassName?: ParagraphClass;
  /** Extra classes for a list (spacing and type size where a place sets them on each paragraph). */
  listClassName?: string;
  /** Extra classes for a sub-heading (its spacing). */
  subheadingClassName?: string;
  /** Extra classes for a link inside the text (a clickable box raises them above its stretched link). */
  linkClassName?: string;
  /** The sub-heading's level: one under the heading the text sits under, so a page never skips a level. */
  subheadingAs: HeadingTag;
  /** Stable anchors for the sub-headings (1-based, in order), e.g. a service page's «Σε αυτή τη σελίδα» links; absent = no id. */
  subheadingId?: (ordinal: number) => string;
}

function joinClasses(...classes: (string | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}

/** A full http(s) address opens in a new tab (`ActionLink`); a site path, an anchor, mailto and tel do not. */
const EXTERNAL_LINK = /^https?:\/\//i;

function Inlines({ inlines, linkClassName }: { inlines: readonly RichInline[]; linkClassName?: string }) {
  return inlines.map((inline, index) => {
    switch (inline.kind) {
      case "text":
        return inline.text;
      case "bold":
        return (
          <strong key={index} className={BOLD_CLASS}>
            <Inlines inlines={inline.children} linkClassName={linkClassName} />
          </strong>
        );
      case "italic":
        return (
          <em key={index}>
            <Inlines inlines={inline.children} linkClassName={linkClassName} />
          </em>
        );
      case "link":
        return (
          <ActionLink key={index} href={inline.href} external={EXTERNAL_LINK.test(inline.href)} className={joinClasses(LINK_CLASS, linkClassName)}>
            <Inlines inlines={inline.children} linkClassName={linkClassName} />
          </ActionLink>
        );
    }
  });
}

function Items({ items, linkClassName }: { items: readonly RichInline[][]; linkClassName?: string }) {
  return items.map((item, index) => (
    <li key={index}>{plainOrInlines(item, linkClassName)}</li>
  ));
}

/** A run list that is one plain text renders as that string alone: the markup an old text always had. */
function plainOrInlines(inlines: readonly RichInline[], linkClassName?: string) {
  const [only] = inlines;
  if (inlines.length === 1 && only.kind === "text") return only.text;
  return <Inlines inlines={inlines} linkClassName={linkClassName} />;
}

/**
 * A note. Screen readers hear «Πληροφορία:» before its words. Its own component, so the message is read only where a
 * note is drawn: `RichText` itself reads none.
 */
function NoteBlock({ inlines, linkClassName }: { inlines: readonly RichInline[]; linkClassName?: string }) {
  const t = useTranslations("richText");
  return (
    <div className={NOTE_CLASS}>
      <p>
        <span className="sr-only">{`${t("note")} `}</span>
        <Inlines inlines={inlines} linkClassName={linkClassName} />
      </p>
    </div>
  );
}

/**
 * Every long text of the site (plan 42 phase 1): paragraphs, bullet and numbered lists, sub-headings, bold,
 * italic, links and the note, from the stored Markdown subset (`rich-text.ts`). Built from React elements only, never
 * from HTML. A paragraph with no formatting is `<p className>{paragraph}</p>`, byte for byte what each place
 * drew before (the goldens and `rich-text.test.ts` pin it).
 */
export function RichText({ paragraphs, paragraphClassName, listClassName, subheadingClassName, linkClassName, subheadingAs: Subheading, subheadingId }: RichTextProps) {
  const blocks = paragraphs.map(parseRichParagraph);
  const isSubheading = blocks.map((block) => block.kind === "subheading");
  return blocks.map((block, index) => {
    const paragraph = paragraphs[index];
    switch (block.kind) {
      case "bullets":
        return (
          <ul key={index} className={joinClasses(BULLETS_CLASS, listClassName)}>
            <Items items={block.items} linkClassName={linkClassName} />
          </ul>
        );
      case "numbered":
        return (
          <ol key={index} start={block.start === 1 ? undefined : block.start} className={joinClasses(NUMBERED_CLASS, listClassName)}>
            <Items items={block.items} linkClassName={linkClassName} />
          </ol>
        );
      case "subheading":
        return (
          <Subheading key={index} id={subheadingId?.(isSubheading.slice(0, index + 1).filter(Boolean).length)} className={joinClasses(SUBHEADING_CLASS, subheadingClassName)}>
            {plainOrInlines(block.inlines, linkClassName)}
          </Subheading>
        );
      case "note":
        return <NoteBlock key={index} inlines={block.inlines} linkClassName={linkClassName} />;
      case "paragraph": {
        const plain = plainParagraphText(block);
        const className = typeof paragraphClassName === "function" ? paragraphClassName(plain ?? paragraph) : paragraphClassName;
        return (
          <p key={index} className={className}>
            {plain ?? <Inlines inlines={block.inlines} linkClassName={linkClassName} />}
          </p>
        );
      }
    }
  });
}
