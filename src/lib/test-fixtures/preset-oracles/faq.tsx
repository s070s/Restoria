import { useTranslations } from "next-intl";
import { AccordionItem } from "@/components/shared/accordion-item";
import { RichText } from "@/components/shared/rich-text";
import { SectionHeading } from "./section-heading";
import { SizeScope } from "@/lib/test-fixtures/size-scope";
import type { FaqEntry, FaqLayout } from "@/lib/faq";
import { childHeading, type HeadingTag } from "@/lib/heading-level";
import { headingText } from "@/lib/section-heading-text";
import type { SectionSizing } from "@/lib/section-size";
import { groupServices } from "@/lib/services-layout";
import { toneClass, type SectionTone } from "@/lib/tone";

/*
 * The FROZEN old markup of the `faq` section (test oracle, plan 42 phase 3, DESIGN-PHASES-2-5 §3.3): the site now
 * draws it from its preset, and `parts-equivalence-wave-d1.test.ts` keeps comparing it with this copy of what
 * `FaqSection` drew before. Its class strings are literal on purpose (not the recipes), so a changed recipe shows up
 * as a difference. Test code only; never change it.
 */

interface FaqOracleProps {
  entries: FaqEntry[];
  layout: Exclude<FaqLayout, "open" | "tinted">;
  tone: SectionTone;
  kicker?: string;
  title?: string;
  intro?: string;
  as: "h1" | "h2";
  size?: SectionSizing | null;
}

const FAQ_LIST_CLASS: Record<Exclude<FaqLayout, "open" | "tinted">, string> = {
  single: "mt-8",
  grouped: "mt-8",
  "two-column": "mt-8 grid grid-cols-1 gap-x-12 lg:grid-cols-2",
};

const FAQ_WIDTH_CLASS: Record<Exclude<FaqLayout, "open" | "tinted">, string> = {
  single: "max-w-3xl",
  grouped: "max-w-3xl",
  "two-column": "max-w-6xl",
};

function FaqQuestion({ entry, subheadingAs = "h3" }: { entry: FaqEntry; subheadingAs?: HeadingTag }) {
  return (
    <AccordionItem summary={entry.q}>
      <RichText paragraphs={entry.paragraphs} paragraphClassName="whitespace-pre-line" subheadingClassName="text-lg md:text-xl" subheadingAs={subheadingAs} />
    </AccordionItem>
  );
}

export function FaqOracle({ entries, layout, tone, kicker, title, intro, as, size }: FaqOracleProps) {
  const t = useTranslations("faqSection");
  if (entries.length === 0) return null;
  const heading = headingText(kicker, title, { kicker: t("kicker"), title: t("title") });
  const GroupHeading = childHeading(as);
  const groups = layout === "grouped" ? groupServices(entries) : [{ heading: null, items: entries }];

  return (
    <section className={toneClass(tone) || undefined}>
      <div className={`mx-auto ${FAQ_WIDTH_CLASS[layout]} px-4 section-y md:px-6`}>
        <SectionHeading kicker={heading.kicker} title={heading.title} subtitle={intro} as={as} />
        <SizeScope size={size}>
          {groups.map(({ heading: group, items: questions }) => (
            <div key={group ?? ""} className={FAQ_LIST_CLASS[layout]}>
              {group ? <GroupHeading className="mb-2 font-display text-xl">{group}</GroupHeading> : null}
              {questions.map((entry, index) => (
                <FaqQuestion key={`${entry.q}-${index}`} entry={entry} subheadingAs={childHeading(group ? GroupHeading : as)} />
              ))}
            </div>
          ))}
        </SizeScope>
      </div>
    </section>
  );
}
