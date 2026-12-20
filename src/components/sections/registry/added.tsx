import { Concerns } from "@/components/sections/concerns";
import { CtaBand } from "@/components/sections/cta-band";
import { FaqSection } from "@/components/sections/faq";
import { LogoStrip } from "@/components/sections/logo-strip";
import { Numbers } from "@/components/sections/numbers";
import { Steps } from "@/components/sections/steps";
import { concernEntries } from "@/lib/concerns";
import { resolveCtaBandLayout } from "@/lib/cta-band";
import { easyUseOn } from "@/lib/easy-use";
import { faqEntries, resolveFaqLayout } from "@/lib/faq";
import { logoStripEntries, resolveLogoStripLayout } from "@/lib/logo-strip";
import { numberEntries, resolveNumbersLayout } from "@/lib/numbers";
import { partsData } from "@/lib/parts/section-data";
import { rowPhoto } from "@/lib/row-photo";
import { safeHref } from "@/lib/safe-urls";
import { bringEntries, resolveStepsLayout, stepEntries } from "@/lib/steps";
import { resolveTone } from "@/lib/tone";
import { motionProps, sizeProp, textProp, type RegistryMap } from "./props";

/**
 * The sections plan 34 adds (DESIGN §5.3): faq, steps, cta-band, logo-strip — generic, for every vertical — and the doctor's
 * «Τι σας απασχολεί» (`concerns`, RS-UI-S01) and «Αριθμοί» (`numbers`, RS-UI-S04). Each
 * entry reads every prop it knows unconditionally (the editor/registry parity test watches the reads), and the
 * components draw nothing when there is nothing to show.
 * One map per group (plan 34 §7.1), composed into `registry` by `../index.tsx`.
 */
export const ADDED_REGISTRY: RegistryMap = {
  // `items[{q, a}]`, plus an optional `group` per question.
  faq: ({ props, as, readers, section }) => (
    <FaqSection
      kicker={textProp(props.kicker)}
      title={textProp(props.title)}
      intro={textProp(props.intro)}
      entries={faqEntries(props.items, readers)}
      layout={resolveFaqLayout(props.layout)}
      tone={resolveTone(props.tone, "plain")}
      as={as}
      size={sizeProp(props)}
      {...(easyUseOn(readers.getSite()) ? { easy: true } : {})}
      {...motionProps({ readers, section })}
    />
  ),
  steps: ({ props, as, readers, section }) => {
    const layout = resolveStepsLayout(props.layout);
    // The numbered look's own props, all read first (the editor/registry parity test lists what is read).
    const photoSrc = textProp(props.photo)?.trim();
    const photoAlt = textProp(props.photoAlt);
    const dimensions = readers.mediaDimensions(photoSrc);
    const photo = photoSrc
      ? { src: photoSrc, url: readers.mediaUrl(photoSrc), width: dimensions?.width ?? null, height: dimensions?.height ?? null, alt: photoAlt ?? "" }
      : null;
    // Operator-typed, so gated: a site path or an http(s) link; anything else draws no button.
    const buttons = {
      primaryLabel: textProp(props.primaryLabel),
      primaryHref: safeHref(props.primaryHref),
      secondaryLabel: textProp(props.secondaryLabel),
      secondaryHref: safeHref(props.secondaryHref),
    };
    return (
      <Steps
        kicker={textProp(props.kicker)}
        title={textProp(props.title)}
        intro={textProp(props.intro)}
        steps={stepEntries(props.items, readers)}
        bringTitle={textProp(props.bringTitle)}
        bring={bringEntries(props.bring)}
        layout={layout}
        tone={resolveTone(props.tone, "plain")}
        as={as}
        size={sizeProp(props)}
        {...motionProps({ readers, section })}
        // Only the numbered look reads them, so the present looks are handed no new key.
        {...(layout === "numbered" ? { photo, ...buttons } : {})}
      />
    );
  },
  // The buttons' links are the site's own (phone, header button, DoctorAnytime), never section props.
  "cta-band": ({ props, locale, as, readers, section }) => (
    <CtaBand
      title={textProp(props.title)}
      text={textProp(props.text)}
      callLabel={textProp(props.callLabel)}
      bookLabel={textProp(props.bookLabel)}
      data={partsData(readers, locale, section)}
      tone={resolveTone(props.tone, "surface")}
      as={as}
      layout={resolveCtaBandLayout(props.layout)}
      photo={rowPhoto(props.photo, readers)}
    />
  ),
  // «Τι σας απασχολεί»: complaints in the patient's words, each with the page the Owner chose.
  concerns: ({ props, as, readers, section }) => {
    // The side column's props, all read first (the editor/registry parity test lists what is read) and handed on only with a value.
    const src = textProp(props.photo)?.trim();
    const photoAlt = textProp(props.photoAlt);
    const cardTitle = textProp(props.cardTitle);
    const cardText = textProp(props.cardText);
    const cardButtonLabel = textProp(props.cardButtonLabel);
    // Operator-typed, so gated: a site path or an http(s) link; anything else draws no button.
    const cardButtonHref = safeHref(props.cardButtonHref);
    const dimensions = readers.mediaDimensions(src);
    const photo = src ? { src, url: readers.mediaUrl(src), width: dimensions?.width ?? null, height: dimensions?.height ?? null, alt: photoAlt ?? "" } : null;
    return (
      <Concerns
        kicker={textProp(props.kicker)}
        title={textProp(props.title)}
        intro={textProp(props.intro)}
        entries={concernEntries(props.items)}
        tone={resolveTone(props.tone, "plain")}
        {...(photo ? { photo } : {})}
        {...(cardTitle ? { cardTitle } : {})}
        {...(cardText ? { cardText } : {})}
        {...(cardButtonLabel ? { cardButtonLabel } : {})}
        {...(cardButtonHref ? { cardButtonHref } : {})}
        as={as}
        {...motionProps({ readers, section })}
      />
    );
  },
  // «Αριθμοί»: the Doctor's own figures, as static text.
  numbers: ({ props, as, readers, section }) => (
    <Numbers
      kicker={textProp(props.kicker)}
      title={textProp(props.title)}
      entries={numberEntries(props.items)}
      layout={resolveNumbersLayout(props.layout)}
      tone={resolveTone(props.tone, "plain")}
      as={as}
      {...motionProps({ readers, section })}
    />
  ),
  // The logos' URLs and sizes are the readers' own (`partsData`), as the entries' are.
  "logo-strip": ({ props, locale, as, readers, section }) => (
    <LogoStrip
      kicker={textProp(props.kicker)}
      title={textProp(props.title)}
      entries={logoStripEntries(props.items, readers)}
      layout={resolveLogoStripLayout(props.layout)}
      tone={resolveTone(props.tone, "plain")}
      as={as}
      data={partsData(readers, locale, section)}
    />
  ),
};
