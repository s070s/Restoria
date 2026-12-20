import type { Content, DoctorContent, Localized } from "@/lib/schema";

/**
 * The names a doctor site derives from its practice facts until the operator writes its own (RS-UX-FIX-02, audit
 * UX-001): the business name is the doctor's name, the search-engine name is «name – specialty». A name left empty
 * (`{ el: "", en: "" }`) is derived; any text is the operator's own and is never replaced. `seoSiteName: null` stays
 * «none», as every site made before this wrote it, so no published page of an existing site changes.
 */

const SEO_NAME_SEPARATOR = " – ";

/** Whether a pair holds no text in either language. */
export function isBlankLocalized(value: Localized | null | undefined): boolean {
  return !value || (value.el.trim() === "" && value.en.trim() === "");
}

/** The business name a site with no `identity.name` of its own has: the doctor's name. */
export function derivedSiteName(practice: DoctorContent["practice"]): Localized {
  return { el: practice.doctorName.el.trim(), en: practice.doctorName.en.trim() };
}

/**
 * «Δρ. Μαρία Κωνσταντίνου – Γαστρεντερολόγος»: the name and the specialty, in a language only when both have text
 * in it (the English page falls back to the Greek one when its text is empty). `null` when the Greek has no text.
 */
export function derivedSeoSiteName(practice: DoctorContent["practice"]): Localized | null {
  const joined = (language: "el" | "en"): string => {
    const name = practice.doctorName[language].trim();
    const specialty = practice.specialty[language].trim();
    return name && specialty ? `${name}${SEO_NAME_SEPARATOR}${specialty}` : "";
  };
  const el = joined("el");
  return el ? { el, en: joined("en") } : null;
}

/**
 * `content` with the derived names written in, for what is drawn or built (`createReaders`); the stored document is
 * never changed, so the editor keeps showing an empty field with the derived value as its hint.
 */
export function withDerivedIdentity(content: Content): Content {
  if (content.vertical !== "doctor") return content;
  const { identity, practice } = content;
  const derivedName = derivedSiteName(practice);
  const name = isBlankLocalized(identity.name) && !isBlankLocalized(derivedName) ? derivedName : identity.name;
  const seoSiteName = identity.seoSiteName !== null && isBlankLocalized(identity.seoSiteName) ? derivedSeoSiteName(practice) : identity.seoSiteName;
  if (name === identity.name && seoSiteName === identity.seoSiteName) return content;
  return { ...content, identity: { ...identity, name, seoSiteName } };
}

/** The Greek name the site's list shows for it: `identity.name`, or the doctor's name while that is empty; `""` for none. */
export function effectiveSiteName(content: Content): string {
  return withDerivedIdentity(content).identity.name.el.trim();
}
