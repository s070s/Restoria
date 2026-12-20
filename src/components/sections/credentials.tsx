import { useTranslations } from "next-intl";
import { drawPreset } from "@/components/parts/parts-section";
import type { SiteMotion } from "@/lib/animation/components";
import { resolveKeyword } from "@/lib/keyword";
import { languageLabels } from "@/lib/language-names";
import { NO_SITE_DATA, withSiteMotion } from "@/lib/parts/parts-data";
import { credentialsPreset } from "@/lib/parts/presets/credentials";
import type { Practice } from "@/lib/readers";
import type { SectionSizing } from "@/lib/section-size";
import type { SectionTone } from "@/lib/tone";

/**
 * How the qualifications are drawn (plan 34, DESIGN §5.2): `timeline` (default) is the markup before plan 34,
 * a bordered vertical list; `cards` puts each one in a bordered card, two per row from small tablets up.
 */
export const CREDENTIALS_LAYOUTS = ["timeline", "cards"] as const;

export type CredentialsLayout = (typeof CREDENTIALS_LAYOUTS)[number];

/** A stored `layout` prop of a `credentials` section, or `timeline` for anything else. */
export function resolveCredentialsLayout(value: unknown): CredentialsLayout {
  return resolveKeyword(value, CREDENTIALS_LAYOUTS, "timeline");
}

/** The section's background when no `tone` is stored: the tinted band it always had. */
export const CREDENTIALS_TONE_DEFAULT: SectionTone = "surface";

interface CredentialsProps extends SiteMotion {
  /** `readers.getPractice(locale).credentials` — derived by the section registry. */
  credentials: Practice["credentials"];
  registrationNo: string | null;
  /** `practice.languages` as typed: a code the `languageNames` messages know
   * (`el`, `en`) prints as its name, any other text as it is, a blank one not
   * at all (`languageLabels`). */
  languages: string[];
  kicker?: string;
  title?: string;
  /** The label before the registration number. Empty leaves the number
   * unlabelled — nothing falls back to the messages file (engine-doctor-parity
   * Appendix A). */
  registrationNoLabel?: string;
  /** The label before the languages. Empty leaves them unlabelled. */
  languagesLabel?: string;
  /** "h1" when this is a page's first section (plan 20/26 §11). */
  as?: "h1" | "h2";
  layout?: CredentialsLayout;
  /** `surface` (default) is the tinted band; `plain` the page background. */
  tone?: SectionTone;
  /** The list's «Μέγεθος» (`sizeProp`); unset = today's list. */
  size?: SectionSizing | null;
}

/**
 * Qualifications timeline + medical-council registration number (plan 17
 * §3) — the trust signal Greek patients look for. Ported from the
 * (now-frozen) `dr-deigmatias` fork's component of the same name; registered
 * in the section registry as `credentials` (`src/components/sections/index.tsx`),
 * which derives the three data props from `readers.getPractice(locale)`.
 * Drawn from its preset tree (plan 42 phase 3, `credentialsPreset`); this
 * component reads its messages once.
 */
export function Credentials({
  credentials,
  registrationNo,
  languages,
  kicker,
  title,
  registrationNoLabel,
  languagesLabel,
  as = "h2",
  layout = "timeline",
  tone = CREDENTIALS_TONE_DEFAULT,
  size = null,
  components,
  section,
}: CredentialsProps) {
  const t = useTranslations("credentials");
  const tLang = useTranslations("languageNames");
  const spoken = languageLabels(languages, tLang);
  const messages = { kicker: t("kicker"), title: t("title") };
  const preset = credentialsPreset({ credentials, registrationNo, spoken, kicker, title, registrationNoLabel, languagesLabel, layout, tone, size, messages });
  return drawPreset(preset, as, withSiteMotion(NO_SITE_DATA, { components, section }));
}
