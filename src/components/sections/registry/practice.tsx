import {
  Credentials,
  CREDENTIALS_TONE_DEFAULT,
  resolveCredentialsLayout,
} from "@/components/sections/credentials";
import { Cv } from "@/components/sections/cv";
import { Expertise } from "@/components/sections/expertise";
import { Insurance, insuranceFees } from "@/components/sections/insurance";
import { hiddenCvParts } from "@/lib/cv-groups";
import { resolveCvLayout } from "@/lib/cv-layout";
import { expertiseChips, resolveExpertiseStyle } from "@/lib/expertise-links";
import { resolveInsuranceStyle } from "@/lib/insurance-style";
import { safeHref } from "@/lib/safe-urls";
import { resolveTone } from "@/lib/tone";
import { motionProps, sizeProp, textProp, type RegistryMap } from "./props";

/**
 * The practice sections (CV, credentials, expertise, insurance) — their data lives in `practice`.
 * One map per group (plan 34 §7.1), composed into `registry` by `../index.tsx`. Every variant prop is read
 * unconditionally (DESIGN §5.1), so the editor-parity test sees each one.
 */
export const PRACTICE_REGISTRY: RegistryMap = {
  cv: ({ props, locale, as, readers, section }) => {
    const { cv, languages, registrationNo } = readers.getPractice(locale);
    // Handed on only when something is hidden: a CV that hides nothing is drawn, and serialised, exactly as before (not even
    // the key: `site-dump.ts` shows an undefined prop, so `undefined` would change the pinned fingerprint of the doctor's page).
    const hiddenGroups = hiddenCvParts(props.hiddenGroups);
    const hidden = hiddenGroups.length > 0 ? { hiddenGroups } : {};
    return (
      <Cv
        cv={cv}
        languages={languages}
        kicker={props.kicker as string | undefined}
        title={props.title as string | undefined}
        headings={props.headings as Partial<Record<string, string>> | undefined}
        // The number is the practice form's, never retyped here; the label is this section's own prop.
        registrationNo={registrationNo}
        registrationNoLabel={textProp(props.registrationNoLabel)}
        as={as}
        layout={resolveCvLayout(props.layout)}
        collapse={props.collapse === true}
        size={sizeProp(props)}
        {...hidden}
        {...motionProps({ readers, section })}
      />
    );
  },
  credentials: ({ props, locale, as, readers, section }) => {
    const { credentials, registrationNo, languages } = readers.getPractice(locale);
    return (
      <Credentials
        credentials={credentials}
        registrationNo={registrationNo}
        languages={languages}
        kicker={props.kicker as string | undefined}
        title={props.title as string | undefined}
        registrationNoLabel={props.registrationNoLabel as string | undefined}
        languagesLabel={props.languagesLabel as string | undefined}
        as={as}
        layout={resolveCredentialsLayout(props.layout)}
        tone={resolveTone(props.tone, CREDENTIALS_TONE_DEFAULT)}
        size={sizeProp(props)}
        {...motionProps({ readers, section })}
      />
    );
  },
  expertise: ({ props, locale, as, readers, section }) => {
    const practice = readers.getPractice(locale);
    const style = resolveExpertiseStyle(props.style);
    // The portrait look's own props (RS-UI-S13), read first whatever the look (the editor/registry parity test lists what is read).
    const intro = textProp(props.intro);
    const portraitSrc = textProp(props.portrait)?.trim();
    const portraitAlt = textProp(props.portraitAlt);
    const portraitOf = (src: string) => {
      const dimensions = readers.mediaDimensions(src);
      return { src, url: readers.mediaUrl(src), width: dimensions?.width ?? null, height: dimensions?.height ?? null, alt: portraitAlt ?? "" };
    };
    // No key for any other look: `site-dump.ts` shows an undefined prop, so a site without the portrait would change.
    const portraitProps =
      style === "portrait"
        ? {
            chips: expertiseChips(practice.expertise, readers.getServicePages(locale)),
            intro,
            portrait: portraitSrc ? portraitOf(portraitSrc) : null,
            doctorName: practice.doctorName,
            specialty: practice.specialty,
          }
        : {};
    return (
      <Expertise
        expertise={practice.expertise}
        kicker={props.kicker as string | undefined}
        title={props.title as string | undefined}
        as={as}
        style={style}
        {...portraitProps}
        size={sizeProp(props)}
        {...motionProps({ readers, section })}
      />
    );
  },
  insurance: ({ props, locale, as, readers, section }) => {
    // The strip's button (RS-UI-S03): read first, whatever the look (the editor/registry parity test lists what is read).
    const style = resolveInsuranceStyle(props.style);
    const linkLabel = textProp(props.linkLabel);
    // Operator-typed, so gated: a site path or an http(s) link; anything else draws no button.
    const linkHref = safeHref(props.linkHref);
    return (
      <Insurance
        insurance={readers.getPractice(locale).insurance}
        kicker={props.kicker as string | undefined}
        title={props.title as string | undefined}
        as={as}
        style={style}
        // No key for any other look: `site-dump.ts` shows an undefined prop, so a site without the strip would change.
        {...(style === "strip" ? { linkLabel, linkHref } : {})}
        fees={insuranceFees(props.fees)}
        feesTitle={textProp(props.feesTitle)}
        feesNote={textProp(props.feesNote)}
        size={sizeProp(props)}
        {...motionProps({ readers, section })}
      />
    );
  },
};
