/**
 * The doctor-hero four-case Book CTA (plan 17 §3): which button(s) to show,
 * and whether the DoctorAnytime button is primary or secondary. Extracted as
 * a pure function so the decision has a plain unit test — `DoctorHero`
 * itself is a synchronous server component, rendered with `react-dom/server`
 * in doctor-hero.test.ts.
 */
export interface DoctorBookingCta {
  showCalcom: boolean;
  showDoctorAnytime: boolean;
  /** "default" when it is the only CTA on offer; "outline" once the on-site
   * Cal.com button already claims the primary style. */
  doctorAnytimeVariant: "default" | "outline";
}

export function resolveDoctorBookingCta(
  hasCalcom: boolean,
  hasDoctorAnytime: boolean,
): DoctorBookingCta {
  return {
    showCalcom: hasCalcom,
    showDoctorAnytime: hasDoctorAnytime,
    doctorAnytimeVariant: hasCalcom ? "outline" : "default",
  };
}
