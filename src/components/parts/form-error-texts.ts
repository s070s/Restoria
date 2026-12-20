import { useTranslations } from "next-intl";
import type { FormErrorTexts } from "@/lib/submit";

/**
 * The refusal texts of a contact form from the `formErrors` messages, translated on the server and passed to
 * `DefinitionForm` as a prop (ENGINE-04). The namespace is not sent to the browser (`CLIENT_NAMESPACES`), so a page
 * without a form carries none of them. Read by the sections that draw a form (`ContactFormSection`, `PartsSection`).
 */
export function useFormErrorTexts(): FormErrorTexts {
  const t = useTranslations("formErrors");
  return {
    unsupportedFile: t("unsupportedFile"),
    turnstileFailed: t("turnstileFailed"),
    rateLimited: t("rateLimited"),
    validationFailed: t("validationFailed"),
    turnstileSlow: t("turnstileSlow"),
    sending: t("sending"),
    requiredMarker: t("requiredMarker"),
    contactPhone: t("contactPhone"),
    contactEmail: t("contactEmail"),
    purposeNotice: t("purposeNotice"),
    // `{label}` stays a slot: `fieldFixText` puts the field's own label there (precompiled messages have no `t.raw`).
    summaryTitle: t("summaryTitle"),
    fixName: t("fixName"),
    fixEmail: t("fixEmail"),
    fixEmailFormat: t("fixEmailFormat"),
    fixPhone: t("fixPhone"),
    fixMessage: t("fixMessage"),
    fixChoice: t("fixChoice", { label: "{label}" }),
    fixDate: t("fixDate"),
    fixFile: t("fixFile"),
    fixConsent: t("fixConsent"),
    fixField: t("fixField", { label: "{label}" }),
  };
}
