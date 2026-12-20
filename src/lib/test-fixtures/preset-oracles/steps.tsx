import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { SectionHeading } from "./section-heading";
import { SizeScope } from "@/lib/test-fixtures/size-scope";
import { childHeading, type HeadingTag } from "@/lib/heading-level";
import { headingText } from "@/lib/section-heading-text";
import type { SectionSizing } from "@/lib/section-size";
import type { StepEntry, StepsLayout } from "@/lib/steps";
import { toneClass, type SectionTone } from "@/lib/tone";

/*
 * The FROZEN old markup of the `steps` section (test oracle, plan 42 phase 3, DESIGN-PHASES-2-5 §3.3): `Steps` as it
 * was before the site drew it from its preset, verbatim (its shared class tables included). Test code only; never
 * change it.
 */

// The class tables of `@/lib/steps` as they were, copied in as literals (sale audit D12).
const HORIZONTAL_COLUMNS: Record<number, string> = {
  1: "",
  2: "md:grid-cols-2",
  3: "md:grid-cols-3",
  4: "md:grid-cols-4",
};
const MAX_COLUMNS = 4;

function stepsListClass(layout: Exclude<StepsLayout, "numbered" | "photo-cards">, count: number): string {
  if (layout === "vertical") return "mt-10 ml-4 space-y-10 border-l border-border pl-8";
  if (layout === "cards") return "mt-10 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3";
  const columns = HORIZONTAL_COLUMNS[Math.min(Math.max(count, 1), MAX_COLUMNS)];
  return `mt-10 grid grid-cols-1 gap-8 ${columns}`.trim();
}

const STEPS_ITEM_CLASS: Record<Exclude<StepsLayout, "numbered" | "photo-cards">, string> = {
  horizontal:
    "relative min-w-0 md:after:absolute md:after:top-4 md:after:left-11 md:after:-right-5 md:after:h-px md:after:bg-border md:after:content-[''] md:last:after:hidden md:nth-[4n]:after:hidden",
  vertical: "relative min-w-0",
  cards: "min-w-0 rounded-2xl border border-border p-6",
};

const STEPS_NUMBER_CLASS: Record<Exclude<StepsLayout, "numbered" | "photo-cards">, string> = {
  horizontal: "flex size-8 items-center justify-center rounded-full bg-gold text-sm font-semibold text-primary-foreground",
  vertical:
    "absolute top-0 -left-12 flex size-8 items-center justify-center rounded-full bg-gold text-sm font-semibold text-primary-foreground",
  cards: "flex size-8 items-center justify-center rounded-full bg-gold text-sm font-semibold text-primary-foreground",
};

interface StepsOracleProps {
  /** `stepEntries(props.items)`. */
  steps: StepEntry[];
  /** `bringEntries(props.bring)`: the «Φέρτε μαζί σας» lines. */
  bring: string[];
  layout: Exclude<StepsLayout, "numbered" | "photo-cards">;
  tone: SectionTone;
  kicker?: string;
  title?: string;
  intro?: string;
  bringTitle?: string;
  /** "h1" when this is a page's first section (plan 20/26 §11). */
  as: "h1" | "h2";
  /** The steps' «Μέγεθος» (`sizeProp`); unset = today's look. */
  size?: SectionSizing | null;
}

/** A heading at a level worked out at render time (`childHeading(as)`). */
function LevelHeading({ level: Tag, className, children }: { level: HeadingTag; className: string; children: ReactNode }) {
  return <Tag className={className}>{children}</Tag>;
}

/**
 * The steps of a visit («Η πρώτη σας επίσκεψη», plan 34, DESIGN §5.3): a numbered `<ol>` side by side, as a
 * vertical timeline or as cards, then an optional «Φέρτε μαζί σας» checklist. No steps and nothing to bring ⇒
 * nothing at all; the editor then shows its placeholder card.
 */
export function StepsOracle({ steps, bring, layout, tone, kicker, title, intro, bringTitle, as, size }: StepsOracleProps) {
  const t = useTranslations("steps");
  if (steps.length === 0 && bring.length === 0) return null;
  const heading = headingText(kicker, title, { kicker: t("kicker"), title: t("title") });
  const childLevel = childHeading(as);

  return (
    <section className={toneClass(tone) || undefined}>
      <div className="mx-auto max-w-6xl px-4 section-y md:px-6">
        <SectionHeading kicker={heading.kicker} title={heading.title} subtitle={intro} as={as} />
        <SizeScope size={size}>
          {steps.length > 0 ? (
            // `role="list"`: Safari drops the list semantics of a list styled `list-none` (Tailwind's reset), and the
            // numbers stay readable, so a screen reader still hears the order.
            <ol role="list" className={stepsListClass(layout, steps.length)}>
              {steps.map((step, index) => (
                <li key={`${step.title}-${index}`} className={STEPS_ITEM_CLASS[layout]}>
                  <span className={STEPS_NUMBER_CLASS[layout]}>
                    {index + 1}
                  </span>
                  {step.title ? (
                    <LevelHeading level={childLevel} className={layout === "vertical" ? "font-display text-lg" : "mt-4 font-display text-lg"}>
                      {step.title}
                    </LevelHeading>
                  ) : null}
                  {step.text ? <p className="mt-2 whitespace-pre-line text-muted-foreground">{step.text}</p> : null}
                </li>
              ))}
            </ol>
          ) : null}
          {bring.length > 0 ? (
            <div className="mx-auto mt-10 max-w-3xl rounded-2xl border border-border p-6">
              <LevelHeading level={childLevel} className="font-display text-lg">
                {bringTitle?.trim() || t("bringTitle")}
              </LevelHeading>
              <ul role="list" className="mt-4 grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
                {bring.map((line, index) => (
                  <li key={`${line}-${index}`} className="flex min-w-0 items-start gap-3">
                    <Check aria-hidden="true" className="mt-1 size-4 shrink-0 text-gold" />
                    <span className="min-w-0 [overflow-wrap:anywhere]">{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </SizeScope>
      </div>
    </section>
  );
}
