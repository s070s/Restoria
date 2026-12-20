import { RichText } from "@/components/shared/rich-text";
import { childHeading } from "@/lib/heading-level";

/*
 * The FROZEN old markup of the `prose` section (test oracle, plan 42 phase 3, DESIGN-PHASES-2-5 §3.3): what `Prose`
 * drew before the site drew it from its preset. Literal class strings on purpose. Test code only; never change it.
 */

const WIDTH_CLASS = {
  narrow: "mx-auto max-w-3xl px-4 section-y md:px-6",
  wide: "mx-auto max-w-5xl px-4 section-y md:px-6",
} as const;

interface ProseOracleProps {
  heading?: string | null;
  body?: string;
  as?: "h1" | "h2";
  width?: keyof typeof WIDTH_CLASS;
}

export function ProseOracle({ heading, body, as: Heading = "h2", width = "narrow" }: ProseOracleProps) {
  const text = typeof body === "string" ? body : "";
  const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim().length > 0);

  return (
    <section className={WIDTH_CLASS[width]}>
      {heading ? <Heading className="text-3xl md:text-4xl">{heading}</Heading> : null}
      <div className={heading ? "mt-6 space-y-4" : "space-y-4"}>
        <RichText
          paragraphs={paragraphs}
          paragraphClassName="leading-relaxed text-muted-foreground"
          listClassName="leading-relaxed text-muted-foreground"
          subheadingClassName="pt-2"
          subheadingAs={childHeading(Heading)}
        />
      </div>
    </section>
  );
}
