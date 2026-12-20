import { Phone } from "lucide-react";
import { MessengerButtons } from "@/components/shared/messenger-buttons";
import { ResponsiveImage } from "@/components/shared/responsive-image";
import type { ContactFacts } from "@/lib/readers";
import { phoneDisplay, phoneHref } from "@/lib/shop-pure";

/*
 * The contact page's opening (RS-UI-S17): a panel in the site's strong color (`--site-strong`, white text at 4.5:1 or more, its
 * near-black fallback too) with the title, a short line and the call and chat buttons, beside a calm photo. On a phone the photo
 * comes first; from `md` it moves to the right.
 */

export const CONTACT_OPENING_CLASS = "mb-10 grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6";
export const CONTACT_OPENING_ALONE_CLASS = "mb-10 grid grid-cols-1";
export const CONTACT_OPENING_PHOTO_BOX_CLASS = "relative aspect-[4/3] overflow-hidden rounded-3xl bg-muted/40 md:order-last md:aspect-auto md:min-h-[26rem]";
export const CONTACT_OPENING_PANEL_CLASS = "flex min-w-0 flex-col justify-center rounded-3xl bg-[color:var(--site-strong,#262626)] px-6 py-10 text-white md:px-10 md:py-14";
/** Solid white, as every text on the strong colour: it is only dark enough for solid white, a faded white falls under 4.5:1. */
const CONTACT_OPENING_KICKER_CLASS = "text-xs font-medium tracking-[0.2em] text-white case-labels";
/** The contact page title's own size steps (`mobile-overflow.test.ts`). */
const CONTACT_OPENING_TITLE_CLASS = "mt-3 text-4xl text-balance break-words md:text-5xl";
const CONTACT_OPENING_INTRO_CLASS = "mt-4 max-w-md text-base leading-relaxed text-white md:text-lg";
export const CONTACT_OPENING_CALL_CLASS =
  "mt-8 inline-flex min-h-12 w-fit items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-neutral-900 outline-none focus-visible:ring-3 focus-visible:ring-white/60";

/** The calm photo beside the panel, resolved by the caller. */
export interface ContactOpeningPhoto {
  src: string;
  url: string | null;
  width: number | null;
  height: number | null;
  alt: string;
}

interface ContactOpeningProps {
  kicker?: string;
  title?: string;
  intro?: string;
  contact: ContactFacts;
  /** The section's heading level: the title, or the kicker when there is no title, is the section's heading. */
  as: "h1" | "h2";
  photo: ContactOpeningPhoto | null;
  newTabNotice: string;
  needsViberNotice: string;
}

export function ContactOpening({ kicker, title, intro, contact, as: Heading, photo, newTabNotice, needsViberNotice }: ContactOpeningProps) {
  const heading = title || kicker;
  const label = title ? kicker : undefined;
  return (
    <div data-contact-opening="" className={photo ? CONTACT_OPENING_CLASS : CONTACT_OPENING_ALONE_CLASS}>
      {photo ? (
        <div className={CONTACT_OPENING_PHOTO_BOX_CLASS}>
          <ResponsiveImage
            src={photo.src}
            url={photo.url}
            alt={photo.alt}
            width={photo.width}
            height={photo.height}
            fill
            sizes="(min-width: 768px) 50vw, 100vw"
            className="object-cover"
          />
        </div>
      ) : null}
      <div className={CONTACT_OPENING_PANEL_CLASS}>
        {label ? <p className={CONTACT_OPENING_KICKER_CLASS}>{label}</p> : null}
        {heading ? <Heading className={CONTACT_OPENING_TITLE_CLASS}>{heading}</Heading> : null}
        {intro ? <p className={CONTACT_OPENING_INTRO_CLASS}>{intro}</p> : null}
        {contact.phone.trim() !== "" ? (
          <a href={phoneHref(contact)} className={CONTACT_OPENING_CALL_CLASS}>
            <Phone className="size-4" aria-hidden="true" />
            {phoneDisplay(contact)}
          </a>
        ) : null}
        <MessengerButtons links={contact.messengers} newTabLabel={newTabNotice} needsViberNotice={needsViberNotice} look="onDark" />
      </div>
    </div>
  );
}
