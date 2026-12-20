import { ResponsiveImage } from "@/components/shared/responsive-image";
import { Reveal } from "@/components/shared/reveal";
import { RichText } from "@/components/shared/rich-text";
import { childHeading } from "@/lib/heading-level";
import type { AboutDoctorLayout } from "@/lib/people-layouts";
import { splitParagraphs } from "@/lib/service-pages";
import { toneClass, type SectionTone } from "@/lib/tone";

export interface AboutDoctorOracleProps {
  /** "photo-left" (default, today's markup), "photo-right" or "stacked" (`resolveAboutLayout`). */
  layout?: AboutDoctorLayout;
  /** "surface" (default, today's tinted band) or "plain" (`resolveTone`). */
  tone?: SectionTone;
  kicker?: string;
  title?: string;
  body?: string;
  /** `content/media/...` path of the portrait — variants only. */
  portraitSrc?: string | null;
  /** `readers.mediaUrl(portraitSrc)`, resolved by the caller. */
  portraitUrl?: string | null;
  portraitWidth?: number | null;
  portraitHeight?: number | null;
  /** The portrait's alt text; empty (the default) marks it decorative. */
  portraitAlt?: string;
  /** "h1" when this is a page's first section (plan 20/26 §11) — which the About page's is. */
  as?: "h1" | "h2";
}

/*
 * The FROZEN old markup of the `about-doctor` section (test oracle, plan 42 phase 3, DESIGN-PHASES-2-5 §3.3): the
 * site now draws it from its preset, and `parts-equivalence-wave-d2.test.ts` keeps comparing it with this copy of
 * what `AboutDoctor` drew before. Its class strings are literal on purpose (not the recipes), so a changed recipe
 * shows up as a difference. Test code only; never change it.
 */
export function AboutDoctorOracle(props: AboutDoctorOracleProps) {
  const { layout = "photo-left", tone = "surface" } = props;
  // A plain tone has no class at all, so the section tag stays bare.
  const sectionClass = toneClass(tone) || undefined;
  if (layout === "stacked") {
    return (
      <section className={sectionClass}>
        <div className="mx-auto max-w-4xl px-4 section-y md:px-6">
          <Reveal className="min-w-0">
            <div className="relative aspect-[16/9] overflow-hidden rounded-lg bg-muted/40">
              <Portrait {...props} sizes="(max-width: 896px) 100vw, 896px" />
            </div>
          </Reveal>
          <Reveal delay={0.15} className="mx-auto mt-8 max-w-2xl text-center">
            <AboutText {...props} />
          </Reveal>
        </div>
      </section>
    );
  }
  const photo = (
    <Reveal key="photo" delay={layout === "photo-right" ? 0.15 : undefined} className="min-w-0">
      <div className="relative aspect-4/3 overflow-hidden rounded-lg bg-muted/40">
        <Portrait {...props} sizes="(max-width: 1024px) 100vw, 50vw" />
      </div>
    </Reveal>
  );
  const text = (
    <Reveal key="text" delay={layout === "photo-right" ? undefined : 0.15} className="min-w-0">
      <AboutText {...props} />
    </Reveal>
  );
  return (
    <section className={sectionClass}>
      <div className="mx-auto grid max-w-6xl items-start gap-10 px-4 section-y md:px-6 lg:grid-cols-2">
        {/* photo-right puts the text first in the DOM too: the reading order matches what is seen at every width. */}
        {layout === "photo-right" ? [text, photo] : [photo, text]}
      </div>
    </section>
  );
}

/**
 * The portrait, cropped from the top (the face sits in the upper third). When the block opens its page (`as="h1"`,
 * the About page) the portrait is the first thing the page shows, so it is the page's one high-priority image
 * (plan 40 A18); further down a page it loads lazily.
 */
function Portrait({ portraitSrc, portraitUrl, portraitWidth, portraitHeight, portraitAlt, as, sizes }: AboutDoctorOracleProps & { sizes: string }) {
  const opensPage = as === "h1";
  return (
    <ResponsiveImage
      src={portraitSrc ?? null}
      url={portraitUrl ?? null}
      alt={portraitAlt ?? ""}
      width={portraitWidth}
      height={portraitHeight}
      fill
      priority={opensPage}
      sizes={sizes}
      className="object-cover object-top"
    />
  );
}

const BODY_CLASS = "mt-6 text-lg leading-relaxed text-muted-foreground";
const KEEP_LINE_BREAKS_CLASS = `${BODY_CLASS} whitespace-pre-line`;

/**
 * The kicker, the title and the bio; an empty one omits its element. A blank line in the bio starts a new paragraph
 * (as in the video intro) and a single line break stays a line break (`whitespace-pre-line`, only on a paragraph that
 * has one, so a plain bio keeps its markup byte for byte).
 */
function AboutText({ kicker, title, body, as: Heading = "h2" }: AboutDoctorOracleProps) {
  const paragraphs = splitParagraphs(body);
  return (
    <>
      {kicker ? <p className="kicker">{kicker}</p> : null}
      {title ? (
        <Heading className="mt-4 text-4xl leading-tight text-balance md:text-5xl">{title}</Heading>
      ) : null}
      <RichText
        paragraphs={paragraphs}
        paragraphClassName={(paragraph) => (paragraph.includes("\n") ? KEEP_LINE_BREAKS_CLASS : BODY_CLASS)}
        listClassName={BODY_CLASS}
        subheadingClassName="mt-8"
        // Always one level under the section's own heading (h3 under the default h2), drawn or not.
        subheadingAs={childHeading(Heading)}
      />
    </>
  );
}
