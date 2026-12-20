import { RichText } from "@/components/shared/rich-text";
import { paragraphsKeepingPlain } from "@/lib/rich-text";

/*
 * The FROZEN old markup of the `legal` section (test oracle, plan 42 phase 3, DESIGN-PHASES-2-5 §3.3): what `Legal`
 * drew before the site drew it from its preset. Literal class strings on purpose. Test code only; never change it, except as the plan names it (RS-AUD-02-x-a: an empty title or clause heading is left out, never drawn as an empty h1 / h2).
 */

const CLAUSE_TEXT_CLASS = "mt-3 leading-relaxed text-muted-foreground";

interface LegalOracleProps {
  title: string;
  lastUpdated: string;
  sections: { h: string; p: string }[];
  as?: "h1" | "h2";
}

export function LegalOracle({ title, lastUpdated, sections, as: Heading = "h2" }: LegalOracleProps) {
  return (
    <>
      <header className="mb-12">
        {title.trim() ? <Heading className="text-4xl md:text-5xl">{title}</Heading> : null}
        {lastUpdated ? <p className="mt-3 text-sm text-muted-foreground">{lastUpdated}</p> : null}
      </header>
      <div className="space-y-10">
        {sections.map((section, index) => (
          <section key={`${index}-${section.h}`}>
            {section.h.trim() ? <h2 className="font-display text-2xl">{section.h}</h2> : null}
            <RichText
              paragraphs={paragraphsKeepingPlain(section.p)}
              paragraphClassName={CLAUSE_TEXT_CLASS}
              listClassName={CLAUSE_TEXT_CLASS}
              subheadingClassName="mt-6 text-lg md:text-xl"
              subheadingAs="h3"
            />
          </section>
        ))}
      </div>
    </>
  );
}
