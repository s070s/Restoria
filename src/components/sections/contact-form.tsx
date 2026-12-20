import { useFormErrorTexts } from "@/components/parts/form-error-texts";
import { drawPreset } from "@/components/parts/parts-section";
import type { SiteMotion } from "@/lib/animation/components";
import { NO_SITE_DATA, withSiteMotion } from "@/lib/parts/parts-data";
import { contactFormPreset } from "@/lib/parts/presets/contact-form";
import type { FormDefinition } from "@/lib/schema";
import type { Locale } from "@/lib/types";

/**
 * A content-defined contact form (plan 23) as a section: the `forms[]` entry
 * named by `formId` (default `"contact"`), rendered by `DefinitionForm` — the
 * form a section-built page can place anywhere. The registry entry derives everything but the
 * copy from the injected readers (`getFormDefinition`, `getTurnstileSiteKey`,
 * `getIntegrations().formDelivery`), so the site and the `/admin` preview draw
 * the same form from their own document.
 *
 * Copy rule (engine-doctor-parity §2.1): an empty `title` or `intro` omits its
 * element and nothing falls back to the messages file. `consentText` and
 * `disabledNotice` are the form's own content-driven wording; when unset the form
 * keeps its neutral defaults (`DefinitionForm`). Delivery off (the default) draws
 * the form inert — see `integrations.formDelivery.enabled`.
 *
 * A `formId` no `forms[]` entry declares renders nothing, so a section left
 * pointing at a deleted form cannot fail the build.
 *
 * Drawn from its preset tree (plan 42 phase 3, `contactFormPreset`): the form is the same form part «Σύνθεση» draws.
 */
interface ContactFormSectionProps extends SiteMotion {
  title?: string;
  intro?: string;
  definition: FormDefinition | null;
  locale: Locale;
  turnstileSiteKey: string | null;
  deliveryEnabled: boolean;
  /** `contact.email` / `contact.phone`, shown under the notice while delivery is off (UXF-09). */
  contactEmail?: string | null;
  contactPhone?: string | null;
  consentText?: string;
  disabledNotice?: string;
  /** "h1" when this is a page's first section (plan 20/26 §11). */
  as?: "h1" | "h2";
  /** RS-UI-C01 «Εύκολη χρήση» (`site.easyUse`): the form's large consent row. */
  easyUse?: boolean;
}

export function ContactFormSection({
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
  as = "h2",
  easyUse = false,
  components,
  section,
}: ContactFormSectionProps) {
  const formErrors = useFormErrorTexts();
  if (!definition) return null;
  // What the form part draws from: this section's one form, the page's language, the Turnstile key, delivery and the contact lines.
  const data = withSiteMotion(
    { ...NO_SITE_DATA, locale, turnstileSiteKey, deliveryEnabled, contactEmail, contactPhone, formDefinition: () => definition, ...(easyUse ? { easyUse: true as const } : {}) },
    { components, section },
  );
  const preset = contactFormPreset({ title, intro, formId: definition.id, consentText, disabledNotice });
  return drawPreset(preset, as, data, undefined, formErrors);
}
