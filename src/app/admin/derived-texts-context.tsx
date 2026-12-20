"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { fullAddressFrom } from "@/lib/address";
import { derivedSeoSiteName, derivedSiteName, isBlankLocalized } from "@/lib/derived-identity";
import type { Content, Localized } from "@/lib/schema";
import { HeroButtonFactsProvider } from "./hero-button-fields";

/**
 * The value a field shows while it is empty, because the site derives it from another field (RS-UX-FIX-02, audit
 * UX-001): the business name and the search-engine name from the doctor's name and specialty, the hero's name and
 * specialty from the same two. The editor frame shares them by the field's label path, like the review marks, and a
 * `LocalizedField` draws its value as the input's placeholder with «από …» under it. Outside a provider nothing is drawn.
 */

interface DerivedText {
  /** What the site shows while the field is empty. */
  readonly value: Localized;
  /** The fields it comes from; the field draws the matching «από …» in the interface language. */
  readonly from: DerivedSource;
}

export type DerivedSource = "doctorName" | "specialty" | "doctorNameAndSpecialty" | "addressParts" | "contactEmail";

const NO_TEXTS: Readonly<Record<string, DerivedText>> = {};
const DerivedTextsContext = createContext<Readonly<Record<string, DerivedText>>>(NO_TEXTS);

/** The derived texts of a document, by the label path of the field each fills; none for a document with no practice. */
export function derivedTexts(content: Content): Record<string, DerivedText> {
  // The whole address line follows its parts while it is stored empty (RS-UX-FIX-05, audit UX-006); every vertical has it.
  const fullAddress = fullAddressFrom(content.contact.address);
  const addressTexts: Record<string, DerivedText> = fullAddress
    ? { "contact.address.full": { value: { el: fullAddress, en: fullAddress }, from: "addressParts" } }
    : {};
  // The contact form's recipient is the contact e-mail while it is empty (RS-UX-FIX-06); every vertical has the form.
  const contactEmail = content.contact.email?.trim();
  const recipientTexts: Record<string, DerivedText> = contactEmail
    ? { "integrations.formDelivery.recipient": { value: { el: contactEmail, en: contactEmail }, from: "contactEmail" } }
    : {};
  const commonTexts = { ...addressTexts, ...recipientTexts };
  if (content.vertical !== "doctor") return commonTexts;
  const { practice, identity } = content;
  const texts: Record<string, DerivedText> = {
    ...commonTexts,
    "identity.name.el": { value: derivedSiteName(practice), from: "doctorName" },
    "sections.doctor-hero.doctorName": { value: practice.doctorName, from: "doctorName" },
    "sections.doctor-hero.specialty": { value: practice.specialty, from: "specialty" },
  };
  // `null` is «none» (a site made before the names were derived): its published pages stay as they are, so no hint.
  const seoName = identity.seoSiteName === null ? null : derivedSeoSiteName(practice);
  if (seoName) texts["identity.seoSiteName.el"] = { value: seoName, from: "doctorNameAndSpecialty" };
  return texts;
}

export function DerivedTextsProvider({ content, children }: { content: Content; children?: ReactNode }) {
  const texts = useMemo(() => derivedTexts(content), [content]);
  return (
    <DerivedTextsContext.Provider value={texts}>
      <HeroButtonFactsProvider content={content}>{children}</HeroButtonFactsProvider>
    </DerivedTextsContext.Provider>
  );
}

/**
 * The placeholder a field draws in the language `shown`, or `null`: only while the field is empty in both languages
 * (text in the other one is what the site shows) and there is something to derive. An empty English derived value
 * falls back to the Greek, as the site does.
 */
export function shownDerivedText(derived: DerivedText | null, value: Localized, shown: keyof Localized): string | null {
  if (!derived || !isBlankLocalized(value) || isBlankLocalized(derived.value)) return null;
  return derived.value[shown].trim() || derived.value.el.trim();
}

/** The derived text of the field at `path`, or `null`. */
export function useDerivedText(path: string): DerivedText | null {
  return useContext(DerivedTextsContext)[path] ?? null;
}
