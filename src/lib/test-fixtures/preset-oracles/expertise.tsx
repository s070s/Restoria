import { useTranslations } from "next-intl";
import type { ChipListVariant } from "@/components/shared/chip-list";
import { SectionHeading } from "./section-heading";
import { SizeScope } from "@/lib/test-fixtures/size-scope";
import type { SectionSizing } from "@/lib/section-size";
import { ChipListOracle } from "./chip-list";

/*
 * The FROZEN old markup of the `expertise` section (test oracle, plan 42 phase 3, DESIGN-PHASES-2-5 §3.3): as it
 * was before the site drew it from its preset, verbatim. Test code only; never change it.
 */

interface ExpertiseProps {
  /** `readers.getPractice(locale).expertise` — derived by the section registry. */
  expertise: string[];
  kicker?: string;
  title?: string;
  /** "h1" when this is a page's first section (plan 20/26 §11). */
  as?: "h1" | "h2";
  /** `chips` (default, the markup before plan 34) or `checklist` (`ChipList`). */
  style?: ChipListVariant;
  /** The list's «Μέγεθος» (`sizeProp`); unset = today's look. */
  size?: SectionSizing | null;
}

/**
 * Short expertise/focus-area chips (plan 17 §3's 2026-07-25 delta), distinct
 * from the fuller `services` list. Renders nothing when the practice lists
 * none. Ported from the (now-frozen) `dr-deigmatias` fork's component of the
 * same name; registered in the section registry as `expertise`
 * (`src/components/sections/index.tsx`).
 */
export function ExpertiseOracle({ expertise, kicker, title, as, style = "chips", size }: ExpertiseProps) {
  const t = useTranslations("expertise");
  if (expertise.length === 0) return null;

  return (
    <section className="mx-auto max-w-4xl px-4 section-y text-center md:px-6">
      <SectionHeading kicker={kicker || t("kicker")} title={title || t("title")} as={as} />
      <SizeScope size={size}>
        <ChipListOracle items={expertise} variant={style} />
      </SizeScope>
    </section>
  );
}
