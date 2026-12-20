import { useTranslations } from "next-intl";
import { Reveal } from "@/components/shared/reveal";
import { SectionHeading } from "./section-heading";
import { SizeScope } from "@/lib/test-fixtures/size-scope";
import { languageLabels } from "@/lib/language-names";
import type { Practice } from "@/lib/readers";
import { staggerDelay } from "@/lib/reveal-delay";
import type { SectionSizing } from "@/lib/section-size";
import { toneClass, type SectionTone } from "@/lib/tone";

/*
 * The FROZEN old markup of the `credentials` section (test oracle, plan 42 phase 3, DESIGN-PHASES-2-5 §3.3): the
 * site now draws it from its preset, and `parts-equivalence.test.ts` keeps comparing it with this copy of what
 * `Credentials` drew before. Its class strings are literal on purpose (not the recipes), so a changed recipe shows
 * up as a difference. Test code only; never change it.
 */

interface CredentialsOracleProps {
  credentials: Practice["credentials"];
  registrationNo: string | null;
  languages: string[];
  kicker?: string;
  title?: string;
  registrationNoLabel?: string;
  languagesLabel?: string;
  as?: "h1" | "h2";
  layout?: "timeline" | "cards";
  tone?: SectionTone;
  size?: SectionSizing | null;
}

function CredentialCards({ credentials }: { credentials: Practice["credentials"] }) {
  return (
    <ul className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
      {credentials.map((c, index) => (
        <li key={`${c.title}-${index}`} className="m-card min-w-0 rounded-xl border border-border p-5">
          {c.year ? <p className="text-sm tracking-widest text-gold case-labels">{c.year}</p> : null}
          <p className="mt-1 font-display text-lg break-words">{c.title}</p>
          {c.institution ? (
            <p className="mt-0.5 text-sm text-muted-foreground">{c.institution}</p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export function CredentialsOracle({
  credentials,
  registrationNo,
  languages,
  kicker,
  title,
  registrationNoLabel,
  languagesLabel,
  as,
  layout = "timeline",
  tone = "surface",
  size,
}: CredentialsOracleProps) {
  const t = useTranslations("credentials");
  const tLang = useTranslations("languageNames");
  const spoken = languageLabels(languages, tLang);
  if (credentials.length === 0 && !registrationNo) return null;

  return (
    <section className={toneClass(tone) || undefined}>
      <div className="mx-auto max-w-4xl px-4 section-y md:px-6">
        <SectionHeading kicker={kicker || t("kicker")} title={title || t("title")} as={as} />
        {credentials.length > 0 ? (
          <SizeScope size={size}>
            {layout === "cards" ? <CredentialCards credentials={credentials} /> : null}
            {layout === "timeline" ? (
              <ol className="mt-8 space-y-6 border-l border-border pl-6">
                {credentials.map((c, index) => (
                  <Reveal as="li" key={`${c.title}-${index}`} delay={staggerDelay(index, 0.08)}>
                    <p className="text-sm tracking-widest text-gold case-labels">{c.year ?? ""}</p>
                    <p className="mt-1 font-display text-lg">{c.title}</p>
                    {c.institution ? (
                      <p className="mt-0.5 text-sm text-muted-foreground">{c.institution}</p>
                    ) : null}
                  </Reveal>
                ))}
              </ol>
            ) : null}
          </SizeScope>
        ) : null}
        {registrationNo || spoken.length > 0 ? (
          <Reveal className="mt-8 flex flex-wrap gap-x-8 gap-y-2 text-sm text-muted-foreground">
            {registrationNo ? (
              <span className="min-w-0">
                {registrationNoLabel ? `${registrationNoLabel}: ` : null}
                <span className="text-foreground">{registrationNo}</span>
              </span>
            ) : null}
            {spoken.length > 0 ? (
              <span className="min-w-0">
                {languagesLabel ? `${languagesLabel}: ` : null}
                <span className="text-foreground">
                  {spoken.join(", ")}
                </span>
              </span>
            ) : null}
          </Reveal>
        ) : null}
      </div>
    </section>
  );
}
