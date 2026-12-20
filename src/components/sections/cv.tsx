import { useTranslations } from "next-intl";
import { drawPreset } from "@/components/parts/parts-section";
import type { SiteMotion } from "@/lib/animation/components";
import { nonEmptyCvGroups, type CvHideable } from "@/lib/cv-groups";
import type { CvLayout } from "@/lib/cv-layout";
import { childHeading } from "@/lib/heading-level";
import { languageLabels } from "@/lib/language-names";
import { NO_SITE_DATA, withSiteMotion } from "@/lib/parts/parts-data";
import { cvPreset } from "@/lib/parts/presets/cv";
import type { Practice } from "@/lib/readers";
import type { SectionSizing } from "@/lib/section-size";

interface CvProps extends SiteMotion {
  /** `readers.getPractice(locale).cv` — derived by the section registry. */
  cv: Practice["cv"];
  /** `practice.languages` as typed: a code the `languageNames` messages know
   * (`el`, `en`) prints as its name, any other text as it is, a blank one not
   * at all (`languageLabels`). */
  languages: string[];
  kicker?: string;
  title?: string;
  /** The group headings, keyed by group (`education`, `experience`,
   * `collaborations`, `memberships`, `publications`) plus `languages`. A
   * missing or empty one omits that heading — its entries still render —
   * and nothing falls back to the messages file (engine-doctor-parity
   * Appendix A). */
  headings?: Partial<Record<string, string>>;
  /** The medical-council number, from `readers.getPractice(locale).registrationNo`; shown only together with its label. */
  registrationNo?: string | null;
  /** Content prop `registrationNoLabel`, already localized («Αρ. Μητρώου Ιατρικού Συλλόγου», no colon). Empty omits the
   * line, and nothing falls back to the messages file (engine-doctor-parity Appendix A). */
  registrationNoLabel?: string;
  /** "h1" when this is a page's first section (plan 20/26 §11). */
  as?: "h1" | "h2";
  /** How the groups are drawn (`resolveCvLayout`); `timeline`, the default, is the markup before plan 34. */
  layout?: CvLayout;
  /** Show only the first `CV_COLLAPSE_AFTER` entries of a long group, the rest behind «Εμφάνιση όλων». */
  collapse?: boolean;
  /** The entries' «Μέγεθος» (`sizeProp`); unset = today's CV. */
  size?: SectionSizing | null;
  /** The parts of the CV left out (`hiddenCvParts`): any of the five groups, or `languages`. Their data stays; empty = today's CV. */
  hiddenGroups?: readonly CvHideable[];
}

/**
 * The doctor's full structured CV (plan 17 §3's 2026-07-25 delta) —
 * education, professional experience, hospital/clinic collaborations,
 * society memberships, and academic publications. Belongs on the About
 * page, not home; each group auto-hides when the practice hasn't filled it
 * in (`nonEmptyCvGroups`, readers.ts), and the whole section auto-hides
 * when there is nothing at all to show. Ported from the (now-frozen)
 * `dr-deigmatias` fork's component of the same name; registered in the
 * section registry as `cv` (`src/components/sections/index.tsx`).
 *
 * The medical-council registration number closes the CV — «label: number», the
 * LAST block, inside the same `Reveal` — when both the practice's number
 * (`practice.registrationNo`, the one place it is edited) and the section's
 * `registrationNoLabel` prop have text. An empty label omits the line; the
 * `credentials` section has a prop of the same name, so a site uses one of
 * the two or the number shows twice. Drawn from its preset tree (plan 42
 * phase 3, `cvPreset`); this component reads its messages once.
 */
export function Cv({
  cv,
  languages,
  kicker,
  title,
  headings,
  registrationNo,
  registrationNoLabel,
  as = "h2",
  layout = "timeline",
  collapse = false,
  size = null,
  hiddenGroups = [],
  components,
  section,
}: CvProps) {
  const t = useTranslations("cv");
  const tLang = useTranslations("languageNames");
  // `registrationNoLabel` is untyped content (the registry passes only a string on, but a caller may not): anything
  // else omits the line instead of crashing the static export on `.trim()`.
  const number = registrationNo?.trim();
  const label = typeof registrationNoLabel === "string" ? registrationNoLabel.trim() : undefined;
  const registration = number && label ? { label, number } : null;
  const groups = nonEmptyCvGroups(cv)
    .filter((group) => !hiddenGroups.includes(group))
    .map((group) => ({
      group,
      heading: headings?.[group],
      entries: cv[group],
      showAllLabel: t("showAll", { count: cv[group].length }),
    }));
  const preset = cvPreset({
    groups,
    spoken: hiddenGroups.includes("languages") ? [] : languageLabels(languages, tLang),
    languagesHeading: headings?.languages,
    registration,
    kicker,
    title: title || t("title"),
    groupHeadingLevel: childHeading(as),
    layout,
    collapse,
    size,
  });
  return drawPreset(preset, as, withSiteMotion(NO_SITE_DATA, { components, section }));
}
