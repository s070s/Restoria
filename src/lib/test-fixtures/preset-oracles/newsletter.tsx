import { NewsletterForm } from "@/components/shared/newsletter-form";
import { Reveal } from "@/components/shared/reveal";
import type { NewsletterStyle } from "@/lib/text-variants";

/*
 * The FROZEN old markup of the `newsletter` section (test oracle, plan 42 phase 3, DESIGN-PHASES-2-5 §3.3): the site
 * now draws it from its preset, and `parts-equivalence.test.ts` keeps comparing it with this copy of what
 * `Newsletter` drew before (the form's generated ids included). Its class strings are literal on purpose (not the
 * recipes), so a changed recipe shows up as a difference. Test code only; never change it.
 */

interface NewsletterOracleProps {
  title?: string;
  consentText?: string;
  successMessage?: string;
  as?: "h1" | "h2";
  style?: NewsletterStyle;
  turnstileSiteKey?: string | null;
}

export function NewsletterOracle({
  title,
  consentText,
  successMessage,
  as: Heading = "h2",
  style = "plain",
  turnstileSiteKey = null,
}: NewsletterOracleProps) {
  return (
    <section className="mx-auto max-w-xl px-4 section-y text-center md:px-6">
      <Reveal className={style === "card" ? "rounded-2xl border border-border bg-surface p-6" : undefined}>
        {title ? <Heading className="text-3xl md:text-4xl">{title}</Heading> : null}
        <div className="mt-6 text-left">
          <NewsletterForm consentText={consentText} successMessage={successMessage} turnstileSiteKey={turnstileSiteKey} />
        </div>
      </Reveal>
    </section>
  );
}
