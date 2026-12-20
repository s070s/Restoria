/*
 * The FROZEN old markup of `SectionHeading` and `KickerTitle` (test oracle, sale audit D12): the heading every preset
 * oracle draws, with the class strings it had before the presets (`parts/recipes.ts` now holds the live ones)
 * copied in as literals, so a change to the live classes moves only the presets' side of the sweep. Test code only;
 * never change it.
 */

const CENTER_CLASS = "text-center max-w-2xl mx-auto";
/** The left-aligned box (its trailing space is the markup it always had). */
const LEFT_CLASS = "text-left max-w-2xl ";
const KICKER_CLASS = "kicker";
const TITLE_CLASS = "mt-4 text-4xl leading-tight text-balance md:text-5xl";
const PROMOTED_CLASS = "text-4xl leading-tight text-balance text-gold case-titles md:text-5xl";
const SUBTITLE_CLASS = "mt-4 text-base text-muted-foreground md:text-lg";

interface KickerTitleProps {
  kicker?: string;
  title?: string;
  as: "h1" | "h2";
  titleClassName: string;
  promotedClassName: string;
}

/** A title: the kicker (if any) as the small label, then the title. No title: the kicker is the heading. */
function KickerTitle({ kicker, title, as: Heading, titleClassName, promotedClassName }: KickerTitleProps) {
  if (title) {
    return (
      <>
        {kicker ? <p className={KICKER_CLASS}>{kicker}</p> : null}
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
  as?: "h1" | "h2";
}

export function SectionHeading({ kicker, title, subtitle, align = "center", as: Heading = "h2" }: SectionHeadingProps) {
  return (
    <div className={align === "center" ? CENTER_CLASS : LEFT_CLASS}>
      <KickerTitle kicker={kicker} title={title} as={Heading} titleClassName={TITLE_CLASS} promotedClassName={PROMOTED_CLASS} />
      {subtitle ? <p className={SUBTITLE_CLASS}>{subtitle}</p> : null}
    </div>
  );
}
