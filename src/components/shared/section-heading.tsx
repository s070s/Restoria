import {
  SECTION_HEADING_CENTER_CLASS,
  SECTION_HEADING_LEFT_CLASS,
  SECTION_HEADING_KICKER_CLASS,
  SECTION_HEADING_PROMOTED_CLASS,
  SECTION_HEADING_SUBTITLE_CLASS,
  SECTION_HEADING_TITLE_CLASS,
} from "@/lib/parts/recipes";

interface KickerTitleProps {
  kicker?: string;
  title?: string;
  as: "h1" | "h2";
  /** The heading's classes when it holds the title (the kicker is then the small `.kicker` label above it). */
  titleClassName: string;
  /** The heading's classes when it holds the promoted kicker: the title's size, in the accent colour and uppercase. */
  promotedClassName: string;
}

/**
 * The kicker-and-title pair, the one place the "no title promotes the kicker" rule lives (ported from the
 * dr-deigmatias fork, plan 34 §10 P1). A title: the kicker (if any) as the small label, then the title as the
 * heading. No title: the kicker itself is the heading — no separate label. Neither: nothing. Each caller passes
 * its own literal size classes; `SectionHeading` and `ContactDetails` use it.
 */
export function KickerTitle({ kicker, title, as: Heading, titleClassName, promotedClassName }: KickerTitleProps) {
  if (title) {
    return (
      <>
        {kicker ? <p className={SECTION_HEADING_KICKER_CLASS}>{kicker}</p> : null}
        <Heading className={titleClassName}>{title}</Heading>
      </>
    );
  }
  if (kicker) return <Heading className={promotedClassName}>{kicker}</Heading>;
  return null;
}

interface SectionHeadingProps {
  kicker?: string;
  title?: string;
  subtitle?: string;
  align?: "left" | "center";
  /** Render the title as this heading level (plan 20/26 §11) — the section
   * registry passes "h1" for a page's first section so every page has
   * exactly one, and "h2" (the default) for every section after it. */
  as?: "h1" | "h2";
}

/**
 * Heading block: gold kicker, serif title, muted subtitle.
 * No title: the kicker itself becomes the heading — same gold colour and
 * uppercase, at the title's size and level (not the small `.kicker` label) —
 * so a section can keep only its short label and still give the page its
 * heading. Neither: no heading at all (callers keep a fallback for one of them).
 */
export function SectionHeading({
  kicker,
  title,
  subtitle,
  align = "center",
  as: Heading = "h2",
}: SectionHeadingProps) {
  return (
    <div className={align === "center" ? SECTION_HEADING_CENTER_CLASS : SECTION_HEADING_LEFT_CLASS}>
      <KickerTitle
        kicker={kicker}
        title={title}
        as={Heading}
        titleClassName={SECTION_HEADING_TITLE_CLASS}
        promotedClassName={SECTION_HEADING_PROMOTED_CLASS}
      />
      {subtitle ? <p className={SECTION_HEADING_SUBTITLE_CLASS}>{subtitle}</p> : null}
    </div>
  );
}
