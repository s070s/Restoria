import { useTranslations } from "next-intl";
import { drawPreset } from "@/components/parts/parts-section";
import type { SiteMotion } from "@/lib/animation/components";
import type { FaqEntry, FaqLayout } from "@/lib/faq";
import { NO_SITE_DATA, withSiteMotion } from "@/lib/parts/parts-data";
import { faqPreset } from "@/lib/parts/presets/faq";
import type { SectionSizing } from "@/lib/section-size";
import type { SectionTone } from "@/lib/tone";

interface FaqSectionProps extends SiteMotion {
  /** `faqEntries(props.items)`: questions with a text, answers split into paragraphs. */
  entries: FaqEntry[];
  layout: FaqLayout;
  tone: SectionTone;
  kicker?: string;
  title?: string;
  intro?: string;
  /** "h1" when this is a page's first section (plan 20/26 §11). */
  as: "h1" | "h2";
  /** The questions' «Μέγεθος» (`sizeProp`); unset = today's look. */
  size?: SectionSizing | null;
  /** RS-UI-C01 «Εύκολη χρήση» (`site.easyUse`): the questions say «Εμφάνιση»/«Απόκρυψη» and their rows are taller. */
  easy?: boolean;
}

/**
 * Frequently asked questions (plan 34, DESIGN §5.3): one column, grouped under headings, or two columns. The
 * questions are native `<details>` elements (no script, no accordion library). No FAQPage structured data (DESIGN
 * §5.3: low yield; FAQ JSON-LD is out of scope until the doctor approves the content, p33-41). No questions ⇒
 * nothing at all; the editor then shows its placeholder card. Drawn from its preset tree (plan 42 phase 3,
 * `faqPreset`); this component reads its messages once.
 */
export function FaqSection({ entries, layout, tone, kicker, title, intro, as, size = null, easy = false, components, section }: FaqSectionProps) {
  const t = useTranslations("faqSection");
  const easyTexts = useTranslations("easyUse");
  const messages = { kicker: t("kicker"), title: t("title") };
  const easyWords = easy ? { show: easyTexts("show"), hide: easyTexts("hide"), openAll: easyTexts("openAll"), closeAll: easyTexts("closeAll") } : undefined;
  const tree = faqPreset({ entries, layout, tone, kicker, title, intro, level: as, size, messages, easy: easyWords });
  return drawPreset(tree, as, withSiteMotion(NO_SITE_DATA, { components, section }));
}
