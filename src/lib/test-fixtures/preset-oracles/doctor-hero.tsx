import { Phone } from "lucide-react";
import { ActionLink } from "@/components/shared/action-link";
import { NewTabText } from "@/components/shared/new-tab-notice";
import { Reveal } from "@/components/shared/reveal";
import { ResponsiveImage } from "@/components/shared/responsive-image";
import { Button } from "@/components/ui/button";
import { resolveDoctorBookingCta, type DoctorBookingCta } from "@/lib/doctor-cta";
import {
  HERO_VEIL_DEFAULT,
  heroPositionClass,
  type DoctorHeroLayout,
  type DoctorHeroPosition,
} from "@/lib/doctor-hero";

/*
 * The FROZEN old markup of the `doctor-hero` section (test oracle, plan 42 phase 3, DESIGN-PHASES-2-5 §3.3): the site
 * now draws it from its preset, and `parts-equivalence.test.ts` keeps comparing it with this copy of what
 * `DoctorHero` drew before (every layout, the veil, the buttons, the image priorities). Its class strings are literal
 * on purpose (not the recipes), so a changed recipe shows up as a difference. Test code only; never change it.
 */

interface DoctorHeroProps {
  /** "split" (default) = text + portrait; "centered" = the brand hero; "full-bleed" = text on a full-width photo;
   * "text-only" = centred text, no photo. Anything else is split. */
  layout?: DoctorHeroLayout;
  kicker?: string;
  doctorName?: string;
  specialty?: string;
  trustLine?: string;
  /** `content/media/...` path of the portrait — variants only. */
  portraitSrc?: string | null;
  /** `readers.mediaUrl(portraitSrc)`, resolved by the caller. */
  portraitUrl?: string | null;
  portraitWidth?: number | null;
  portraitHeight?: number | null;
  /** The portrait's alt text; empty (the default) marks it decorative. */
  portraitAlt?: string;
  /** centered: the full-bleed photo behind the veil. Same path/url/size trio as the portrait. */
  backgroundSrc?: string | null;
  backgroundUrl?: string | null;
  backgroundWidth?: number | null;
  backgroundHeight?: number | null;
  /** centered: percent of `--background` laid over the photo; already clamped by the caller
   * (`resolveHeroVeil`). */
  backgroundVeil?: number;
  /** centered: which part of the photo survives the crop. */
  backgroundPosition?: DoctorHeroPosition;
  /** centered: `identity.logo`, resolved by the caller. Decorative (`alt=""`): the name is the `<h1>`. */
  logoSrc?: string | null;
  logoUrl?: string | null;
  logoWidth?: number | null;
  logoHeight?: number | null;
  /** `presence.doctoranytime` — null hides that button. */
  doctorAnytimeUrl: string | null;
  /** Whether an on-site Cal.com widget exists for the primary button to lead to: Cal.com is set up AND a served
   * page holds a `cal-booking` section (`readers.getCalBookingHref`). False = the button is left out and the
   * DoctorAnytime / phone buttons stand in. */
  hasCalcom: boolean;
  /** Where the Cal.com button leads: a site path with the anchor, `/contact#cal-booking-inline`, or the
   * same-page anchor (the default, for a caller that knows the widget is on this page). */
  calcomHref?: string;
  /** "h1" (the default) when this is the first section of its page, "h2" after (plan 39, SECTA-03): a page has
   * exactly one `<h1>`, and a hero placed lower also drops the top space that clears the header. */
  as?: HeroHeading;
  /** The on-site Cal.com button's text. Empty omits that button. */
  bookOnlineLabel?: string;
  /** The DoctorAnytime button's text when it is the only booking button.
   * Empty omits it. */
  bookDoctorAnytimeLabel?: string;
  /** The same button's text when the Cal.com button is drawn beside it (the
   * outlined variant). Empty omits it. */
  bookDoctorAnytimeSecondaryLabel?: string;
  /** `contact.phone` as a `tel:` link (`phoneHref`), resolved by the caller; null hides the Call button. */
  callHref?: string | null;
  /** The Call button's text, e.g. «Καλέστε μας» (plan 36 WP4). Empty omits the button. */
  callLabel?: string;
  /** centered: also show the buttons from `sm` up (plan 36 WP4). Off = the buttons only below `sm`, where the
   * header's booking pill is hidden — the look every centred hero had before WP4, kept for existing sites. */
  desktopButtons?: boolean;
}

type HeroHeading = "h1" | "h2";

/** Whether the hero is the first section of its page: the only one whose images are worth loading at high priority. */
const opensItsPage = (heading: HeroHeading) => heading === "h1";

/** The space above the hero: under the fixed header when it opens the page, an ordinary section's gap otherwise. */
const TOP_SPACE_FIRST = { phone: "pt-24", wide: "md:pt-28" };
const TOP_SPACE_LATER = { phone: "pt-12", wide: "md:pt-14" };
const topSpace = (heading: HeroHeading) => (heading === "h1" ? TOP_SPACE_FIRST : TOP_SPACE_LATER);

interface BookingButtons {
  calcomLabel: string;
  calcomHref: string;
  doctorAnytimeLabel: string;
  doctorAnytimeVariant: DoctorBookingCta["doctorAnytimeVariant"];
  doctorAnytimeUrl: string | null;
  callLabel: string;
  callHref: string | null;
}

/** Which buttons render, with which wording. The label is the switch: the CTA decision
 * (`resolveDoctorBookingCta`) says a button is *possible*, and an empty label — never a
 * message-catalogue fallback — leaves it out. The Call button needs a phone and its own label.
 * `null` when there is nothing to draw, so the row around the buttons goes too. */
function bookingButtons(cta: DoctorBookingCta, props: DoctorHeroProps): BookingButtons | null {
  const { bookOnlineLabel, bookDoctorAnytimeLabel, bookDoctorAnytimeSecondaryLabel, callHref = null } = props;
  // The DoctorAnytime label follows the booking setup (Cal.com on site or not), not whether
  // the Cal.com button's own label is filled in.
  const calcomLabel = cta.showCalcom ? (bookOnlineLabel ?? "") : "";
  const doctorAnytimeLabel = cta.showDoctorAnytime
    ? ((cta.showCalcom ? bookDoctorAnytimeSecondaryLabel : bookDoctorAnytimeLabel) ?? "")
    : "";
  const callLabel = callHref ? (props.callLabel ?? "") : "";
  if (!calcomLabel && !doctorAnytimeLabel && !callLabel) return null;
  return {
    calcomLabel,
    calcomHref: props.calcomHref ?? DEFAULT_CALCOM_HREF,
    doctorAnytimeLabel,
    doctorAnytimeVariant: cta.doctorAnytimeVariant,
    doctorAnytimeUrl: props.doctorAnytimeUrl,
    callLabel,
    callHref,
  };
}

/** The outline button paints `bg-background` but sets no text colour, so in the full-bleed hero it would inherit
 * the section's `text-white`; on a light theme that is white text on a white pill. Pin the label to the matching
 * foreground. */
const OUTLINE_TEXT_CLASS = " text-foreground";
/** The id `cal-booking.tsx` renders on its inline widget — that section owns no id of its own. */
const DEFAULT_CALCOM_HREF = "#cal-booking-inline";
const HERO_BUTTON_CLASS = "m-button h-12 rounded-full px-8 text-sm tracking-wide";

function BookingButtonRow({ buttons }: { buttons: BookingButtons }) {
  const outlineTextClass = buttons.doctorAnytimeVariant === "outline" ? OUTLINE_TEXT_CLASS : "";
  return (
    <>
      {buttons.calcomLabel ? (
        <Button asChild className={HERO_BUTTON_CLASS}>
          {/* A page path gets the locale prefix (ActionLink); the same-page anchor stays a plain link. */}
          <ActionLink href={buttons.calcomHref} external={false}>
            {buttons.calcomLabel}
          </ActionLink>
        </Button>
      ) : null}
      {buttons.doctorAnytimeLabel ? (
        <Button asChild variant={buttons.doctorAnytimeVariant} className={`${HERO_BUTTON_CLASS}${outlineTextClass}`}>
          <a href={buttons.doctorAnytimeUrl ?? undefined} target="_blank" rel="noopener noreferrer">
            {buttons.doctorAnytimeLabel}
            <NewTabText />
          </a>
        </Button>
      ) : null}
      {/* The phone is the secondary action next to booking: always the outlined button, last in the row. */}
      {buttons.callLabel && buttons.callHref ? (
        <Button asChild variant="outline" className={`${HERO_BUTTON_CLASS}${OUTLINE_TEXT_CLASS}`}>
          <a href={buttons.callHref}>
            <Phone aria-hidden="true" />
            {buttons.callLabel}
          </a>
        </Button>
      ) : null}
    </>
  );
}

/**
 * The doctor-vertical hero (plan 17 §3), in two layouts chosen by `layout`
 * (`resolveHeroLayout`, doctor-hero.ts — anything but "centered" is split):
 *
 * - "split" (the default): kicker, name, specialty, trust line, the four-case
 *   Book CTA (`resolveDoctorBookingCta`, doctor-cta.ts) and the portrait.
 * - "centered" (plan 33): the brand hero — `identity.logo`, the name (the
 *   page's `<h1>`), the specialty and an optional tagline, centred over an
 *   optional full-bleed photo under a `--background` veil. No kicker, no
 *   portrait. The header carries the booking CTA from `sm` up (navbar.tsx), so
 *   by default the buttons only render below `sm`; `desktopButtons` shows them
 *   at every width (plan 36 WP4, audit I11), for a site that opts in.
 *
 * The Cal.com branch stays dormant (renders nothing) until the booking extra
 * (plan 18) is actually enabled — `hasCalcom` is false until then.
 *
 * Ported from the (now-frozen) `dr-deigmatias` fork's component of the same
 * name; registered in the section registry as `doctor-hero`
 * (`src/components/sections/index.tsx`).
 *
 * Every text is a prop and an empty one omits its element — nothing falls
 * back to copy in the messages file (engine-doctor-parity Appendix A). That includes the buttons: a button whose label is empty is
 * not drawn (the Cal.com, DoctorAnytime and Call ones alike), and with
 * none drawn the row around them goes too. A synchronous server component
 * with no hooks: its name is the page's `<h1>` when it is the first section (`as`),
 * an `<h2>` — without the header's top space — anywhere else.
 */
export function DoctorHeroOracle(props: DoctorHeroProps) {
  const cta = resolveDoctorBookingCta(props.hasCalcom, Boolean(props.doctorAnytimeUrl));
  const buttons = bookingButtons(cta, props);
  if (props.layout === "centered") return <CenteredHero {...props} buttons={buttons} />;
  if (props.layout === "full-bleed") return <FullBleedHero {...props} buttons={buttons} />;
  if (props.layout === "text-only") return <TextOnlyHero {...props} buttons={buttons} />;
  return <SplitHero {...props} buttons={buttons} />;
}

/**
 * The split layout, safe at phone widths (plan 33, p33-28; `src/lib/mobile-overflow.test.ts` pins it).
 * The grid names its base column (`grid-cols-1` = `minmax(0, 1fr)`): with columns only from `lg:`
 * it has ONE implicit `auto` column below `lg`, as wide as its widest item's min-content, and a
 * surname is one word — «Παπαδόπουλος» is 382 px at `text-5xl` in a 286-359 px box — so the column
 * outgrew the screen and the section's `overflow-hidden` cut the text off. The name starts at
 * `text-4xl` (287 px at the doctor site's 17 px root, 270 px at 16 px) and `break-words` splits
 * a word that still does not fit.
 */
function SplitHero({
  kicker,
  doctorName,
  specialty,
  trustLine,
  portraitSrc,
  portraitUrl,
  portraitWidth,
  portraitHeight,
  portraitAlt,
  backgroundSrc,
  backgroundUrl,
  backgroundWidth,
  backgroundHeight,
  backgroundVeil,
  backgroundPosition,
  as: Heading = "h1",
  buttons,
}: DoctorHeroProps & { buttons: BookingButtons | null }) {
  const top = topSpace(Heading);
  return (
    <section className={`relative overflow-hidden ${top.phone} pb-12 ${top.wide} md:pb-14`}>
      <HeroBackground
        backgroundSrc={backgroundSrc}
        backgroundUrl={backgroundUrl}
        backgroundWidth={backgroundWidth}
        backgroundHeight={backgroundHeight}
        backgroundVeil={backgroundVeil}
        backgroundPosition={backgroundPosition}
        Heading={Heading}
      />
      {/* With a photo the grid is `relative`, so the text and the portrait paint above the photo and its veil. */}
      <div className={`${backgroundUrl ? "relative " : ""}mx-auto grid max-w-6xl grid-cols-1 items-center gap-0 px-4 md:grid-cols-[1.15fr_0.85fr] md:grid-rows-[1fr_auto_auto_auto_1fr] md:gap-x-8 md:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:gap-x-10`}>
        {kicker || doctorName || specialty ? (
          <Reveal className="text-center md:col-start-1 md:row-start-2 md:text-left">
            {kicker ? <p className="kicker">{kicker}</p> : null}
            {doctorName ? (
              <Heading className="mt-4 text-4xl leading-tight break-words text-balance sm:text-5xl md:text-5xl lg:text-6xl">
                {doctorName}
              </Heading>
            ) : null}
            {specialty ? (
              <p className="mt-3 font-display text-xl text-gold italic md:text-2xl">{specialty}</p>
            ) : null}
          </Reveal>
        ) : null}

        <Reveal className="mt-10 first:mt-0 md:col-start-2 md:row-span-5 md:row-start-1 md:mt-0" delay={0.15}>
          <div className="relative mx-auto aspect-square w-full max-w-sm overflow-hidden rounded-2xl bg-muted/40">
            <ResponsiveImage
              src={portraitSrc ?? null}
              url={portraitUrl ?? null}
              alt={portraitAlt ?? ""}
              width={portraitWidth}
              height={portraitHeight}
              fill
              sizes="(max-width: 415px) calc(100vw - 32px), (max-width: 767px) 384px, (max-width: 1023px) 38vw, 384px"
              className="object-cover"
            />
          </div>
        </Reveal>

        {buttons ? (
          <Reveal className="md:col-start-1 md:row-start-4">
            <div className="mt-9 mx-auto flex w-fit max-w-full flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-center md:mx-0 md:justify-start">
              <BookingButtonRow buttons={buttons} />
            </div>
          </Reveal>
        ) : null}

        {trustLine ? (
          <Reveal className="text-center md:col-start-1 md:row-start-3 md:text-left">
            <p className="mx-auto mt-6 max-w-lg text-base leading-relaxed text-muted-foreground md:mx-0 md:text-lg">
              {trustLine}
            </p>
          </Reveal>
        ) : null}
      </div>
    </section>
  );
}

type HeroBackgroundProps = Pick<
  DoctorHeroProps,
  "backgroundSrc" | "backgroundUrl" | "backgroundWidth" | "backgroundHeight" | "backgroundVeil" | "backgroundPosition"
> & { Heading: HeroHeading };

/** The photo, its veil and the header scrim of the centred and split layouts (nothing without a photo). */
function HeroBackground({
  backgroundSrc,
  backgroundUrl,
  backgroundWidth,
  backgroundHeight,
  backgroundVeil = HERO_VEIL_DEFAULT,
  backgroundPosition = "center",
  Heading,
}: HeroBackgroundProps) {
  if (!backgroundUrl) return null;
  return (
    <>
      {/* Decorative, and the LCP element: priority = eager + high fetch priority. The blur is baked into the
          file (no CSS blur: it costs GPU and feathers the edges). */}
      <ResponsiveImage
        src={backgroundSrc ?? null}
        url={backgroundUrl}
        alt=""
        width={backgroundWidth}
        height={backgroundHeight}
        fill
        priority={opensItsPage(Heading)}
        sizes="100vw"
        className={`object-cover ${heroPositionClass(backgroundPosition)}`}
      />
      {/* The veil: a solid --background layer at N% opacity — the same composite as color-mix(--background N%,
          transparent), with no color-mix() floor, and it follows the theme's light/dark token pair. */}
      <div aria-hidden="true" className="absolute inset-0 bg-background" style={{ opacity: backgroundVeil / 100 }} />
      {/* The header scrim: the fixed header is transparent over this photo on the first screen and carries small
          grey text (the inactive language switcher), which needs ~90% effective veil. 75% flat over the top
          112 px (80 px row + a ~32 px announcement bar), fading out by 160 px. Only a hero that opens the page
          sits under the header. */}
      {Heading === "h1" ? (
        <div
          aria-hidden="true"
          data-hero-scrim
          className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-linear-to-b from-background/75 from-70% to-transparent"
        />
      ) : null}
    </>
  );
}

/** The centred hero's button row: one centred row from `sm` (opted in), or hidden from `sm` (the default). */
const CENTERED_BUTTONS_EVERY_WIDTH_CLASS = "mt-3 mx-auto flex w-fit max-w-full flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-center";
const CENTERED_BUTTONS_PHONE_ONLY_CLASS = "mt-3 mx-auto flex w-fit max-w-full flex-col items-stretch gap-3 sm:hidden";

function CenteredHero({
  doctorName,
  specialty,
  trustLine,
  backgroundSrc,
  backgroundUrl,
  backgroundWidth,
  backgroundHeight,
  backgroundVeil = HERO_VEIL_DEFAULT,
  backgroundPosition = "center",
  logoSrc,
  logoUrl,
  logoWidth,
  logoHeight,
  desktopButtons = false,
  as: Heading = "h1",
  buttons,
}: DoctorHeroProps & { buttons: BookingButtons | null }) {
  const top = topSpace(Heading);
  // A page has one high-priority image (plan 40 A18): the photo behind the text, when the hero opens the page. The mark
  // above the name is on the same first screen, so it loads at once but without asking for high priority; with no
  // photo it is the one image, and takes the priority itself. A hero further down the page loads its images lazily.
  const opensPage = opensItsPage(Heading);
  return (
    <section
      data-hero-layout="centered"
      className={`relative isolate flex min-h-[26rem] items-center justify-center overflow-hidden bg-background px-4 ${top.phone} pb-12 text-center sm:min-h-[30rem] md:min-h-[36rem] ${top.wide} md:pb-14 lg:min-h-[866px]`}
    >
      <HeroBackground
        backgroundSrc={backgroundSrc}
        backgroundUrl={backgroundUrl}
        backgroundWidth={backgroundWidth}
        backgroundHeight={backgroundHeight}
        backgroundVeil={backgroundVeil}
        backgroundPosition={backgroundPosition}
        Heading={Heading}
      />

      {/* `min-w-0` and no fixed width wider than a 320 px phone: the column can never push the page sideways. */}
      <div className="relative flex w-full max-w-4xl min-w-0 flex-col items-center gap-3 md:gap-4">
        {logoUrl ? (
          <ResponsiveImage
            src={logoSrc ?? null}
            url={logoUrl}
            alt=""
            width={logoWidth}
            height={logoHeight}
            priority={opensPage && !backgroundUrl}
            eager={opensPage && Boolean(backgroundUrl)}
            sizes="(min-width: 1024px) 480px, 320px"
            className="mb-3 h-28 w-auto max-w-full object-contain sm:h-36 md:mb-5 md:h-52 lg:h-[280px]"
          />
        ) : null}
        {/* No Reveal in this layout: the hero is the first screen, where Reveal never animates anyway. */}
        {/* `w-full min-w-0`: a flex-col item sizes to its longest word, so a long surname was wider than the phone
            (SECTA-01); at full width the word wraps inside the column. The text stays centred (`text-center`). */}
        {doctorName ? (
          <Heading className="w-full min-w-0 text-4xl leading-tight [overflow-wrap:break-word] text-balance sm:text-5xl lg:text-6xl">
            {doctorName}
          </Heading>
        ) : null}
        {specialty ? (
          <p className="min-w-0 font-display text-2xl font-medium text-balance text-gold [overflow-wrap:anywhere] md:text-3xl">{specialty}</p>
        ) : null}
        {trustLine ? (
          <p className="mt-2 max-w-2xl min-w-0 text-base leading-relaxed text-balance text-foreground/80 [overflow-wrap:anywhere] md:text-lg">
            {trustLine}
          </p>
        ) : null}
        {buttons ? (
          <div className={desktopButtons ? CENTERED_BUTTONS_EVERY_WIDTH_CLASS : CENTERED_BUTTONS_PHONE_ONLY_CLASS}>
            <BookingButtonRow buttons={buttons} />
          </div>
        ) : null}
      </div>
    </section>
  );
}

/**
 * The full-bleed layout (plan 34, DESIGN §5.2): the background photo fills the section, a fixed dark gradient
 * rises from the bottom, and the white text sits bottom-left on it. No veil and no portrait. No Reveal: the
 * name is the page's LCP text on the first screen, where Reveal never animates. Without a photo the
 * section is a dark band, so the white text keeps its contrast.
 */
function FullBleedHero({
  kicker,
  doctorName,
  specialty,
  trustLine,
  backgroundSrc,
  backgroundUrl,
  backgroundWidth,
  backgroundHeight,
  backgroundPosition = "center",
  as: Heading = "h1",
  buttons,
}: DoctorHeroProps & { buttons: BookingButtons | null }) {
  return (
    <section
      data-hero-layout="full-bleed"
      className={`relative isolate flex min-h-[70svh] items-end overflow-hidden bg-neutral-900 px-4 ${topSpace(Heading).phone} pb-10 text-white md:px-6 md:pb-12`}
    >
      {backgroundUrl ? (
        <>
          {/* Decorative, and the LCP element: `priority` = eager + high fetch priority (only when the hero opens the page). */}
          <ResponsiveImage
            src={backgroundSrc ?? null}
            url={backgroundUrl}
            alt=""
            width={backgroundWidth}
            height={backgroundHeight}
            fill
            priority={opensItsPage(Heading)}
            sizes="100vw"
            className={`-z-10 object-cover ${heroPositionClass(backgroundPosition)}`}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 -z-10 bg-linear-to-t from-black/70 via-black/30 to-black/10"
          />
        </>
      ) : null}
      {/* The header is transparent on the first screen and carries small grey text: the centred layout's scrim. */}
      {Heading === "h1" ? (
        <div
          aria-hidden="true"
          data-hero-scrim
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-40 bg-linear-to-b from-background/75 from-70% to-transparent"
        />
      ) : null}
      <div className="mx-auto w-full max-w-6xl min-w-0">
        {/* The text sits on its own dark panel: over a bright photo (a white wall, a window) the gradient alone
            leaves the upper lines near 2:1. The panel keeps white text at 4.5:1 or more on any photo, and the
            kicker turns white here, because gold on the panel is too faint (WCAG 1.4.3). */}
        <div className="max-w-2xl min-w-0 rounded-2xl bg-black/55 p-6 md:p-8">
          {kicker ? <p className="text-[0.7rem] font-medium tracking-[0.28em] text-white case-labels">{kicker}</p> : null}
          {doctorName ? (
            <Heading className="mt-4 text-4xl leading-tight break-words text-balance sm:text-5xl md:text-6xl">
              {doctorName}
            </Heading>
          ) : null}
          {specialty ? <p className="mt-3 font-display text-xl text-white/90 italic md:text-2xl">{specialty}</p> : null}
          {trustLine ? (
            <p className="mt-5 max-w-lg text-base leading-relaxed text-white/90 md:text-lg">{trustLine}</p>
          ) : null}
          {buttons ? (
            <div className="mt-8 flex w-fit max-w-full flex-col items-stretch gap-3 sm:flex-row sm:items-center">
              <BookingButtonRow buttons={buttons} />
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/**
 * The text-only layout (plan 34, DESIGN §5.2): kicker, name, specialty, trust line and the buttons, centred, with
 * no photo at all. No Reveal, for the same LCP reason as above.
 */
function TextOnlyHero({
  kicker,
  doctorName,
  specialty,
  trustLine,
  as: Heading = "h1",
  buttons,
}: DoctorHeroProps & { buttons: BookingButtons | null }) {
  const top = topSpace(Heading);
  return (
    <section data-hero-layout="text-only" className={`px-4 ${top.phone} pb-12 text-center md:px-6 ${top.wide} md:pb-14`}>
      <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-col items-center">
        {kicker ? <p className="kicker">{kicker}</p> : null}
        {doctorName ? (
          <Heading className="mt-4 w-full min-w-0 text-4xl leading-tight break-words text-balance sm:text-5xl md:text-6xl">
            {doctorName}
          </Heading>
        ) : null}
        {specialty ? <p className="mt-3 font-display text-xl text-gold italic md:text-2xl">{specialty}</p> : null}
        {trustLine ? (
          <p className="mt-6 max-w-xl text-base leading-relaxed text-muted-foreground md:text-lg">{trustLine}</p>
        ) : null}
        {buttons ? (
          <div className="mt-9 mx-auto flex w-fit max-w-full flex-col items-stretch gap-3 sm:flex-row sm:items-center">
            <BookingButtonRow buttons={buttons} />
          </div>
        ) : null}
      </div>
    </section>
  );
}
