import { Car, MapPin, Phone } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { ContactOpening, type ContactOpeningPhoto } from "@/components/sections/contact-opening";
import { ConsentEmbed } from "@/components/shared/consent-embed";
import { LazyIframe } from "@/components/shared/lazy-iframe";
import { mapIframe } from "@/components/shared/map-frame";
import { MessengerButtons } from "@/components/shared/messenger-buttons";
import { useNewTabNotice } from "@/components/shared/new-tab-notice";
import { OpeningHoursList } from "@/components/shared/opening-hours-list";
import { hoursSentences } from "@/lib/hours-sentences";
import { Reveal } from "@/components/shared/reveal";
import { KickerTitle } from "@/components/shared/section-heading";
import { buildMapEmbedUrl, mapOpenUrl } from "@/lib/content-resolve";
import { mapHeightClass } from "@/lib/media-layouts";
import { formatRanges } from "@/lib/hours";
import type { HoursClosure } from "@/lib/open-now";
import type { ContactFacts } from "@/lib/readers";
import { sectionContainer } from "@/lib/section-container";
import { phoneDisplay, phoneHref, WEEK_FROM_MONDAY } from "@/lib/shop-pure";
import { PAGE_ADDRESS_ATTRIBUTE, PAGE_HOURS_ATTRIBUTE, PAGE_PHONE_ATTRIBUTE } from "@/lib/site-chrome";
import {
  CONTACT_CARDS_GRID_CLASS,
  CONTACT_SPLIT_CARDS_CLASS,
  CONTACT_SPLIT_CLASS,
  CONTACT_SPLIT_MAP_CLASS,
  type ContactDetailsLayout,
} from "@/lib/text-variants";
import type { Locale, Weekday } from "@/lib/types";

interface ContactDetailsProps {
  kicker?: string;
  title?: string;
  intro?: string;
  addressTitle?: string;
  phoneTitle?: string;
  hoursTitle?: string;
  parkingTitle?: string;
  /** Empty, missing or whitespace-only omits the whole parking card (`hasParkingCard`). */
  parkingBody?: string | null;
  /** `readers.getContactFacts()` — the address, phone, coordinates and the week's hours. */
  contact: ContactFacts;
  /** The Owner's closed days (`readers.getHoursClosures()`), for the «open now» line; none when omitted. */
  closures?: readonly HoursClosure[];
  /** "h1" when this is a page's first section (plan 20/26 §11) — which the contact page's is. */
  as?: "h1" | "h2";
  /** `cards` (default, today's markup), `split-with-map`: the cards on the left, the map on the right (plan 34, D4), or `opening`. */
  layout?: ContactDetailsLayout;
  /** 'opening' only (RS-UI-S17): the calm photo beside the panel; null = none. */
  opening?: { photo: ContactOpeningPhoto | null };
  /** The facts the split layout's map is built from — the same ones the `map-embed` section reads. */
  map?: { googleMapsUrl: string | null; coords: { lat: number; lng: number } | null; addressQuery: string };
  /**
   * The split layout's map waits behind the click-to-load card (the default, unlike the `map-embed` section, whose
   * default since plan 41 is to load by itself: every split-layout site was published with the card, and loading a Google
   * map without asking sends the visitor's IP address to Google before any consent and needs the privacy and cookie texts
   * to say so, the Owner's call per site). `false` loads it on demand (`LazyIframe`), as `map-embed` does. UXF2-B6-D
   * review: kept on purpose, the proposal to drop the card by default was rejected.
   */
  requireConsent?: boolean;
}

/**
 * Whether the parking card is drawn at all: only when its body has text. An
 * empty, missing or whitespace-only body omits the card (title and icon
 * included) — the operator's way of removing it. The doctor's own values
 * arrive as `{el, en}` pairs, and an explicit empty pair resolves to "" in
 * both locales.
 */
export function hasParkingCard(body: string | null | undefined): boolean {
  return typeof body === "string" && body.trim().length > 0;
}

/**
 * The doctor's contact page block: a centred header (kicker, title, intro)
 * above a two-column grid of cards — address, phone,
 * opening hours, and parking. Ported from the (now-frozen) `dr-deigmatias`
 * fork's contact page; registered in the section registry as
 * `contact-details` (`src/components/sections/index.tsx`).
 *
 * Two layouts (plan 34, D4): `cards` (the default, the markup above) and `split-with-map` — the same cards in one
 * column on the left and the Google map on the right from `lg` up, behind the same click-to-load `ConsentEmbed`
 * card the `map-embed` section uses by default and built by the same `buildMapEmbedUrl`. Without anything to
 * build a map from, the split falls back to the cards layout. A third, `opening` (RS-UI-S17), puts `ContactOpening` in the
 * centered header's place, over the cards.
 *
 * All wording is a prop and an empty one omits its element: nothing falls
 * back to the messages file. Only vertical-neutral UI strings stay there: the
 * weekday names (`days`) and «closed» (`common`). The facts
 * come from `getContactFacts()` (any vertical); they carry no parking data,
 * hence the parking card's own two props.
 *
 * The address card has no directions button (Owner 2026-11-22): the map further down the page, with its
 * «Άνοιγμα στους Χάρτες Google» link, and the phone's action bar give the way there.
 *
 * The phone card ends with two LABELLED chat buttons (WhatsApp, Viber: `MessengerButtons`, drawn from
 * `contact.messengers`) under the landline, and with nothing at all when the document has no usable
 * `contact.mobile`. The mobile number itself is never printed and never a `tel:` link (plan 33, p33-26).
 *
 * Card titles are one level under the section's own heading (`h2` under an
 * `h1`, `h3` under an `h2`), unlike the fork's fixed `h3`, so the page's
 * outline never skips a level (`npm run audit-headings`). The look is the
 * same: the classes decide it.
 *
 * The title starts at `text-4xl` and steps up once, at `md` (`md:text-5xl`), the size of every
 * other page title, with `break-words` as the last line of defence: a long Greek word such as
 * «Επικοινωνήστε» is 373.9 px wide at `text-5xl` (51 px at the doctor site's 17 px
 * root) and 280.5 px at `text-4xl`, inside a 286-359 px box on a phone. At
 * `text-5xl` it widened the layout viewport, and the fixed header and the menu sheet
 * with it (plan 33, p33-28; `src/lib/mobile-overflow.test.ts` pins the classes). The step
 * stays at `md` (768 px and up), where the box is wide enough; it never goes to `text-6xl`,
 * which made the contact title bigger than every other page title.
 */
export function ContactDetails({
  kicker,
  title,
  intro,
  addressTitle,
  phoneTitle,
  hoursTitle,
  parkingTitle,
  parkingBody,
  contact,
  closures,
  as: Heading = "h2",
  layout = "cards",
  opening,
  map,
  requireConsent = true,
}: ContactDetailsProps) {
  const tConsent = useTranslations("consent");
  const tCommon = useTranslations("common");
  const newTabNotice = useNewTabNotice();
  const CardHeading = Heading === "h1" ? "h2" : "h3";
  const cards = (
    <ContactCards
      addressTitle={addressTitle}
      phoneTitle={phoneTitle}
      hoursTitle={hoursTitle}
      parkingTitle={parkingTitle}
      parkingBody={parkingBody}
      contact={contact}
      closures={closures}
      CardHeading={CardHeading}
    />
  );
  // The split layout needs a map: with no Business Profile link, coordinates or address there is none, and the
  // cards keep their own layout instead of sitting beside an empty half.
  const mapSrc = layout === "split-with-map" && map ? buildMapEmbedUrl(map.googleMapsUrl, map.coords, map.addressQuery) : null;

  // The opening's panel takes the header's place, with or without words: its call and chat buttons are its point.
  const openingLook = layout === "opening" ? opening : undefined;

  // The same room above and below as every section; as a page's first section it starts where the services page starts
  // (AUD-11-a-001); the room below is the Owner's (2026-11-30).
  return (
    <section className={sectionContainer("section-y")}>
      {openingLook ? (
        <ContactOpening
          kicker={kicker}
          title={title}
          intro={intro}
          contact={contact}
          as={Heading}
          photo={openingLook.photo}
          newTabNotice={newTabNotice}
          needsViberNotice={tCommon("needsViber")}
        />
      ) : kicker || title || intro ? (
        ContactDetailsHeader({ kicker, title, intro, Heading })
      ) : null}

      {mapSrc ? (
        <div className={CONTACT_SPLIT_CLASS}>
          <Reveal className={CONTACT_SPLIT_CARDS_CLASS}>{cards}</Reveal>
          {ContactDetailsMap({ mapSrc, requireConsent, addressQuery: map?.addressQuery, tConsent, newTabNotice })}
        </div>
      ) : (
        <Reveal className={CONTACT_CARDS_GRID_CLASS}>{cards}</Reveal>
      )}
    </section>
  );
}

/** The centred header (kicker, title, intro) over the cards; a plain function, called by `ContactDetails`. */
function ContactDetailsHeader({
  kicker,
  title,
  intro,
  Heading,
}: Pick<ContactDetailsProps, "kicker" | "title" | "intro"> & { Heading: NonNullable<ContactDetailsProps["as"]> }) {
  return (
    <header className="mb-10 text-center">
      <KickerTitle
        kicker={kicker}
        title={title}
        as={Heading}
        titleClassName="mt-4 text-4xl text-balance break-words md:text-5xl"
        promotedClassName="text-4xl break-words text-gold case-titles md:text-5xl"
      />
      {intro ? <p className="mx-auto mt-4 max-w-xl text-muted-foreground">{intro}</p> : null}
    </header>
  );
}

/** The split layout's map column: behind the click-to-load card, or loaded on demand. A plain function, called by `ContactDetails`. */
function ContactDetailsMap({
  mapSrc,
  requireConsent,
  addressQuery,
  tConsent,
  newTabNotice,
}: {
  mapSrc: string;
  requireConsent: boolean;
  addressQuery: string | undefined;
  tConsent: ReturnType<typeof useTranslations<"consent">>;
  newTabNotice: ReturnType<typeof useNewTabNotice>;
}) {
  return (
    <div className={CONTACT_SPLIT_MAP_CLASS}>
      {requireConsent ? (
        <ConsentEmbed
          label={tConsent("mapLabel")}
          description={tConsent("mapDescription")}
          buttonLabel={tConsent("mapButton")}
          className={mapHeightClass("md")}
        >
          {mapIframe({ src: mapSrc, title: tConsent("mapLabel"), heightClass: mapHeightClass("md") })}
        </ConsentEmbed>
      ) : (
        <LazyIframe
          src={mapSrc}
          title={tConsent("mapLabel")}
          heightClass={mapHeightClass("md")}
          address={addressQuery}
          openHref={mapOpenUrl(mapSrc)}
          openLabel={tConsent("mapOpen")}
          newTabLabel={newTabNotice}
        />
      )}
    </div>
  );
}

/** Whether the address has any part to print. */
function hasAddressParts({ street, zip, area, city }: ContactFacts["address"]): boolean {
  return [street, zip, area, city].some((part) => part.trim() !== "");
}

/** Whether all four address parts are filled (a whitespace-only part counts as empty). */
function isCompleteAddress({ street, zip, area, city }: ContactFacts["address"]): boolean {
  return [street, zip, area, city].every((part) => part.trim() !== "");
}

/**
 * The address card's second line of a partial address: «16342 Ηλιούπολη» or «Αθήνα» (zip, area, a comma, the city),
 * with the separator of a missing part left out.
 */
function placeLine({ zip, area, city }: ContactFacts["address"]): string {
  const place = [zip, area].filter((part) => part.trim() !== "").join(" ");
  return [place, city].filter((part) => part.trim() !== "").join(", ");
}

const ADDRESS_CLASS = "mt-3 text-sm leading-relaxed text-muted-foreground";

/** The phone number at body size and full strength, so the one thing a patient may want to tap is not grey small print. */
const PHONE_LINK_CLASS = "mt-1 inline-flex min-h-11 max-w-full items-center [overflow-wrap:anywhere] text-base font-medium text-foreground transition-colors hover:text-gold";

/** The address lines. A complete address keeps the flat children it always had, so its RSC payload does not change. */
function addressParagraph(address: ContactFacts["address"]) {
  if (isCompleteAddress(address)) {
    return (
      <p className={ADDRESS_CLASS}>
        {address.street}
        <br />
        {address.zip} {address.area}, {address.city}
      </p>
    );
  }
  const place = placeLine(address);
  return (
    <p className={ADDRESS_CLASS}>
      {address.street}
      {address.street.trim() && place ? <br /> : null}
      {place}
    </p>
  );
}

/** The phone card: the number as a `tel:` link and the chat buttons. */
function ContactCardsPhone({
  phoneTitle,
  contact,
  CardHeading,
  newTabNotice,
  tCommon,
}: {
  phoneTitle: ContactDetailsProps["phoneTitle"];
  contact: ContactFacts;
  CardHeading: CardHeadingTag;
  newTabNotice: ReturnType<typeof useNewTabNotice>;
  tCommon: ReturnType<typeof useTranslations<"common">>;
}) {
  return (
    // Same for the phone number (`PAGE_PHONE_ATTRIBUTE`).
    <div className="min-w-0" {...{ [PAGE_PHONE_ATTRIBUTE]: "" }}>
      {phoneTitle ? (
        <CardHeading className="flex items-center gap-2 text-sm font-medium tracking-[0.12em] text-gold case-labels [overflow-wrap:anywhere]">
          <Phone className="size-4" /> {phoneTitle}
        </CardHeading>
      ) : null}
      <a
        href={phoneHref(contact)}
        className={PHONE_LINK_CLASS}
      >
        {phoneDisplay(contact)}
      </a>
      <MessengerButtons links={contact.messengers} newTabLabel={newTabNotice} needsViberNotice={tCommon("needsViber")} />
    </div>
  );
}

/** The four cards (address, phone, hours, parking), the same in every layout. */
function ContactCards({
  addressTitle,
  phoneTitle,
  hoursTitle,
  parkingTitle,
  parkingBody,
  contact,
  closures,
  CardHeading,
}: Omit<ContactDetailsProps, "kicker" | "title" | "intro" | "as" | "layout" | "opening" | "map" | "requireConsent"> & { CardHeading: "h2" | "h3" }) {
  const tDays = useTranslations("days");
  const tCommon = useTranslations("common");
  const tHours = useTranslations("hours");
  const locale = useLocale() as Locale;
  const newTabNotice = useNewTabNotice();
  // Monday first: `DAY_ORDER` (and so the facts) starts on Sunday.
  const week = WEEK_FROM_MONDAY.map((day) => contact.hours.find((row) => row.day === day)).filter(
    (row): row is ContactFacts["hours"][number] => row !== undefined,
  );
  const hasAddress = hasAddressParts(contact.address);
  const hasPhone = contact.phone.trim() !== "";
  // The hours card needs hours that were entered: without any, «Κλειστό» seven times would tell visitors it is shut.
  const hasHoursCard = contact.hasHours && week.length > 0;

  return (
    <>
      {hasAddress ? <ContactCardsAddress addressTitle={addressTitle} address={contact.address} CardHeading={CardHeading} /> : null}

      {hasPhone ? (
        <ContactCardsPhone phoneTitle={phoneTitle} contact={contact} CardHeading={CardHeading} newTabNotice={newTabNotice} tCommon={tCommon} />
      ) : contact.messengers.length > 0 ? (
        <div className="min-w-0">
          <MessengerButtons links={contact.messengers} newTabLabel={newTabNotice} needsViberNotice={tCommon("needsViber")} />
        </div>
      ) : null}

      {hasHoursCard ? (
        <ContactCardsHours
          hoursTitle={hoursTitle}
          week={week}
          contact={contact}
          closures={closures}
          locale={locale}
          CardHeading={CardHeading}
          tDays={tDays}
          tCommon={tCommon}
          tHours={tHours}
        />
      ) : null}

      {hasParkingCard(parkingBody) ? <ContactCardsParking parkingTitle={parkingTitle} parkingBody={parkingBody} CardHeading={CardHeading} /> : null}
    </>
  );
}

/** The heading element a card's title is drawn with: one level under the section's own heading. */
type CardHeadingTag = "h2" | "h3";

/** The address card. */
function ContactCardsAddress({
  addressTitle,
  address,
  CardHeading,
}: {
  addressTitle: ContactDetailsProps["addressTitle"];
  address: ContactFacts["address"];
  CardHeading: CardHeadingTag;
}) {
  return (
    // The marker hides the footer's own address row on this page, so the address shows once (`PAGE_ADDRESS_ATTRIBUTE`).
    <div className="min-w-0" {...{ [PAGE_ADDRESS_ATTRIBUTE]: "" }}>
      {addressTitle ? (
        <CardHeading className="flex items-center gap-2 text-sm font-medium tracking-[0.12em] text-gold case-labels [overflow-wrap:anywhere]">
          <MapPin className="size-4" /> {addressTitle}
        </CardHeading>
      ) : null}
      {addressParagraph(address)}
    </div>
  );
}

/** The opening-hours card. */
function ContactCardsHours({
  hoursTitle,
  week,
  contact,
  closures,
  locale,
  CardHeading,
  tDays,
  tCommon,
  tHours,
}: {
  hoursTitle: ContactDetailsProps["hoursTitle"];
  week: ContactFacts["hours"];
  contact: ContactFacts;
  closures: ContactDetailsProps["closures"];
  locale: Locale;
  CardHeading: CardHeadingTag;
  tDays: ReturnType<typeof useTranslations<"days">>;
  tCommon: ReturnType<typeof useTranslations<"common">>;
  tHours: ReturnType<typeof useTranslations<"hours">>;
}) {
  return (
    // The marker hides the footer's own hours column on this page, so the hours show once (`PAGE_HOURS_ATTRIBUTE`).
    <div className="min-w-0" {...{ [PAGE_HOURS_ATTRIBUTE]: "" }}>
      {hoursTitle ? (
        <CardHeading className="text-sm font-medium tracking-[0.12em] text-gold case-labels">
          {hoursTitle}
        </CardHeading>
      ) : null}
      <OpeningHoursList
        rows={week.map((day) => ({ day: day.day, label: tDays(day.day), text: day.open ? formatRanges(day.ranges) : tCommon("closed") }))}
        hours={contact.hours}
        closures={closures}
        locale={locale}
        listLabel={hoursTitle || tHours("listLabel")}
        labels={{
          today: tCommon("today"),
          openNow: tCommon("openNow"),
          closedNow: tCommon("closedNow"),
          // The sentences keep their {placeholders} for the browser (`hoursSentences`). They live in `hours`, a
          // server-only namespace, so the browser's catalogue stays as it was.
          ...hoursSentences((key, values) => tHours(key, values)),
          days: Object.fromEntries(WEEK_FROM_MONDAY.map((day) => [day, tDays(day)])) as Record<Weekday, string>,
        }}
      />
    </div>
  );
}

/** The parking card. */
function ContactCardsParking({
  parkingTitle,
  parkingBody,
  CardHeading,
}: {
  parkingTitle: ContactDetailsProps["parkingTitle"];
  parkingBody: ContactDetailsProps["parkingBody"];
  CardHeading: CardHeadingTag;
}) {
  return (
    <div className="min-w-0">
      {parkingTitle ? (
        <CardHeading className="flex items-center gap-2 text-sm font-medium tracking-[0.12em] text-gold case-labels [overflow-wrap:anywhere]">
          <Car className="size-4" /> {parkingTitle}
        </CardHeading>
      ) : null}
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{parkingBody}</p>
    </div>
  );
}
