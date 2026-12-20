import { useFormErrorTexts } from "@/components/parts/form-error-texts";
import { DefinitionForm } from "@/components/shared/definition-form-lazy";
import { Reveal } from "@/components/shared/reveal";
import type { FormDefinition } from "@/lib/schema";
import type { Locale } from "@/lib/types";

/*
 * The FROZEN old markup of the `contact-form` section (test oracle, plan 42 phase 3, DESIGN-PHASES-2-5 §3.3): the
 * site now draws the section from its preset, and `parts-equivalence-wave-c.test.ts` keeps comparing it with this
 * copy of what `ContactFormSection` drew before. Its class strings are literal on purpose (not the recipes), so a
 * changed recipe shows up as a difference. Test code only; never change it.
 */

interface ContactFormOracleProps {
  title?: string;
  intro?: string;
  definition: FormDefinition | null;
  locale: Locale;
  turnstileSiteKey: string | null;
  deliveryEnabled: boolean;
  /** UXF-09: what a form that cannot send offers instead, handed to the form unchanged (the markup this oracle freezes is the section's around it). */
  contactEmail?: string | null;
  contactPhone?: string | null;
  consentText?: string;
  disabledNotice?: string;
  as?: "h1" | "h2";
}

export function ContactFormOracle({
  title,
  intro,
  definition,
  locale,
  turnstileSiteKey,
  deliveryEnabled,
  contactEmail,
  contactPhone,
  consentText,
  disabledNotice,
  as: Heading = "h2",
}: ContactFormOracleProps) {
  // The form's refusal texts come from its server parent now (ENGINE-04); the markup this oracle freezes is unchanged.
  const errorTexts = useFormErrorTexts();
  if (!definition) return null;

  return (
    <section className="mx-auto max-w-3xl px-4 section-y md:px-6">
      <Reveal>
        {title ? <Heading className="text-3xl md:text-4xl">{title}</Heading> : null}
        {intro ? <p className="mt-4 text-muted-foreground">{intro}</p> : null}
        <div className="mt-8">
          <DefinitionForm
            definition={definition}
            locale={locale}
            turnstileSiteKey={turnstileSiteKey}
            deliveryEnabled={deliveryEnabled}
            contactEmail={contactEmail}
            contactPhone={contactPhone}
            consentText={consentText}
            disabledNotice={disabledNotice}
            errorTexts={errorTexts}
          />
        </div>
      </Reveal>
    </section>
  );
}
