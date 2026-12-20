"use client";

import { createContext, useContext, useMemo, type ReactElement, type ReactNode } from "react";
import { calBookingHref } from "@/lib/cal-booking-page";
import { HERO_BUTTON_LABELS, visibleHeroButtonLabels, type HeroButtonFacts } from "@/lib/doctor-hero";
import { resolvedPages } from "@/lib/page-rules";
import type { Content } from "@/lib/schema";
import { SECTION_TYPE_SET } from "@/lib/section-types";
import { ui } from "@/lib/ui-text";

/** The `data-field-path` wrappers of the hero's four button-text fields, in the order the form draws them. */
const BUTTON_LABEL_NAMES: readonly string[] = HERO_BUTTON_LABELS;

/** Whether `name` is one of the hero's button-text props: `FieldsEditor` gathers these into one group. */
export function isHeroButtonLabel(name: string): boolean {
  return BUTTON_LABEL_NAMES.includes(name);
}

/** The facts that decide which buttons the hero draws, read from the document the way the site's readers do. */
function heroButtonFacts(content: Content): HeroButtonFacts {
  const calcom = calBookingHref(content.integrations.calcom, resolvedPages(content), SECTION_TYPE_SET);
  const doctorAnytime = content.presence.doctoranytime;
  return {
    hasCalcom: calcom !== null,
    // The hero's own tests: it draws the DoctorAnytime button on any link and the call button on any non-blank phone (`callHref`, registry/people.tsx).
    hasDoctorAnytime: Boolean(doctorAnytime),
    hasPhone: content.contact.phone.trim() !== "",
  };
}

/** The facts of the document being edited; `null` outside the editor frame, where the form shows all four texts as before. */
const HeroButtonFactsContext = createContext<HeroButtonFacts | null>(null);

/** Shares the hero's button facts with the section form (mounted by the frame's `DerivedTextsProvider`, which already follows the document). */
export function HeroButtonFactsProvider({ content, children }: { content: Content; children?: ReactNode }) {
  const facts = useMemo(() => heroButtonFacts(content), [content]);
  return <HeroButtonFactsContext.Provider value={facts}>{children}</HeroButtonFactsContext.Provider>;
}

/**
 * The hero's four button texts (UXF-33, audit A4-14): the text of each button the site really draws first, the texts
 * of the buttons it does not draw under a closed «Άλλα κουμπιά», where whatever was written stays. Outside the editor
 * frame (no document to read) all four are shown, as before.
 */
export function HeroButtonFields({ children }: { children: ReactElement[] }) {
  const facts = useContext(HeroButtonFactsContext);
  if (!facts) return <>{children}</>;
  const drawn = visibleHeroButtonLabels(facts);
  const shown = children.filter((field) => drawn.some((name) => name === field.key));
  const others = children.filter((field) => !shown.includes(field));
  return (
    <>
      {shown}
      {others.length > 0 ? (
        <details className="admin-details" data-other-buttons="">
          <summary>{ui("Άλλα κουμπιά")}</summary>
          <div className="field-group" style={{ marginTop: "0.6rem" }}>
            {others}
          </div>
        </details>
      ) : null}
    </>
  );
}
