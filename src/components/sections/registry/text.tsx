import { CalBooking } from "@/components/sections/cal-booking";
import { ContactDetails } from "@/components/sections/contact-details";
import { ContactFormSection } from "@/components/sections/contact-form";
import { FreeformSection } from "@/components/sections/freeform";
import { Legal } from "@/components/sections/legal";
import { Newsletter } from "@/components/sections/newsletter";
import { Prose } from "@/components/sections/prose";
import { contactFormId } from "@/lib/contact-skip";
import { easyUseOn } from "@/lib/easy-use";
import { splitMapLoadsOnDemand } from "@/lib/media-layouts";
import { safeHref } from "@/lib/safe-urls";
import { resolveContactDetailsLayout, resolveNewsletterStyle, resolveProseWidth } from "@/lib/text-variants";
import { legalClauses, motionProps, textProp, type DrawsNothingMap, type RegistryMap } from "./props";

/**
 * The booking calendar has no heading of its own, and a contact form whose `formId` no `forms[]` entry declares draws
 * nothing: neither may take the page's h1 from the next section.
 */
export const TEXT_DRAWS_NOTHING: DrawsNothingMap = {
  "cal-booking": () => true,
  "contact-form": ({ props, readers }) => !readers.getFormDefinition(contactFormId(props)),
};

/**
 * The text and contact sections (prose, newsletter, contact details, contact form, legal, booking, freeform).
 * One map per group (plan 34 §7.1), composed into `registry` by `../index.tsx`.
 */
export const TEXT_REGISTRY: RegistryMap = {
  prose: ({ props, as, readers, section }) => {
    const width = resolveProseWidth(props.width);
    const linkLabel = textProp(props.linkLabel);
    const linkHref = safeHref(props.linkHref);
    return (
      <Prose
        heading={props.heading as string | null | undefined}
        body={props.body as string}
        as={as}
        width={width}
        link={width === "split" && linkLabel && linkHref ? { label: linkLabel, href: linkHref } : null}
        {...motionProps({ readers, section })}
      />
    );
  },
  newsletter: ({ props, as, readers, section }) => (
    <Newsletter
      // `heading` is the prop this section read before it was named `title` like every other
      // section's; a document still carrying it keeps its heading.
      title={(props.title ?? props.heading) as string | undefined}
      consentText={props.consentText as string | undefined}
      successMessage={props.successMessage as string | undefined}
      as={as}
      style={resolveNewsletterStyle(props.style)}
      turnstileSiteKey={readers.getTurnstileSiteKey()}
      {...motionProps({ readers, section })}
    />
  ),
  "contact-details": ({ props, locale, as, readers }) => {
    const contact = readers.getContact();
    // The address in this page's language (the English parts on /en when the owner gave any).
    const facts = readers.getContactFacts(locale);
    const layout = resolveContactDetailsLayout(props.layout);
    // The opening's photo (RS-UI-S17), read first whatever the layout (the editor/registry parity test lists what is read).
    const photoSrc = textProp(props.photo)?.trim();
    const photoAlt = textProp(props.photoAlt);
    const photoOf = (src: string) => {
      const dimensions = readers.mediaDimensions(src);
      return { src, url: readers.mediaUrl(src), width: dimensions?.width ?? null, height: dimensions?.height ?? null, alt: photoAlt ?? "" };
    };
    // No key for any other layout: `site-dump.ts` shows an undefined prop, so a site without the opening would change.
    const openingProps = layout === "opening" ? { opening: { photo: photoSrc ? photoOf(photoSrc) : null } } : {};
    return (
      <ContactDetails
        kicker={props.kicker as string | undefined}
        title={props.title as string | undefined}
        intro={props.intro as string | undefined}
        addressTitle={props.addressTitle as string | undefined}
        phoneTitle={props.phoneTitle as string | undefined}
        hoursTitle={props.hoursTitle as string | undefined}
        parkingTitle={props.parkingTitle as string | undefined}
        parkingBody={props.parkingBody as string | null | undefined}
        contact={facts}
        closures={readers.getHoursClosures(locale)}
        as={as}
        layout={layout}
        {...openingProps}
        // The split layout's map: the same three facts the `map-embed` section reads.
        map={{ googleMapsUrl: readers.getPresence().googleMaps, coords: contact.coords, addressQuery: facts.address.full }}
        // The map waits behind its click-to-load card unless the section says a literal `false` (see `ContactDetails`).
        requireConsent={!splitMapLoadsOnDemand(props.requireConsent)}
      />
    );
  },
  // The form itself is a `forms[]` entry, found by `formId` (default "contact"); the
  // Turnstile key and the delivery flag come from the same document, so the site and
  // the /admin preview each draw their own. A `formId` nothing declares renders nothing.
  "contact-form": ({ props, locale, as, readers, section }) => (
    <ContactFormSection
      title={textProp(props.title)}
      intro={textProp(props.intro)}
      consentText={textProp(props.consentText)}
      disabledNotice={textProp(props.disabledNotice)}
      definition={readers.getFormDefinition(contactFormId(props))}
      locale={locale}
      turnstileSiteKey={readers.getTurnstileSiteKey()}
      deliveryEnabled={readers.getIntegrations().formDelivery.enabled}
      contactEmail={readers.getContact().email}
      contactPhone={readers.getContact().phone}
      as={as}
      {...(easyUseOn(readers.getSite()) ? { easyUse: true } : {})}
      {...motionProps({ readers, section })}
    />
  ),
  // `resolveSections` has already localized every `{el, en}` pair in `props`
  // (title, lastUpdated, each clause's h and p), so they arrive as plain
  // strings here — no `L()` call. A section added without props renders an
  // empty page, not a crash.
  legal: ({ props, as, readers, section }) => (
    <Legal
      title={typeof props.title === "string" ? props.title : ""}
      lastUpdated={typeof props.lastUpdated === "string" ? props.lastUpdated : ""}
      sections={legalClauses(props.sections)}
      as={as}
      {...motionProps({ readers, section })}
    />
  ),
  "cal-booking": ({ readers, laterBookingSlot, section }) => <CalBooking calcom={readers.getIntegrations().calcom} later={laterBookingSlot} {...motionProps({ readers, section })} />,
  freeform: ({ props, as, readers, section }) => (
    <FreeformSection props={props} mediaUrl={readers.mediaUrl} mediaDimensions={readers.mediaDimensions} as={as} {...motionProps({ readers, section })} />
  ),
};
