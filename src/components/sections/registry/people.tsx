import { AboutDoctor } from "@/components/sections/about-doctor";
import { DoctorHero } from "@/components/sections/doctor-hero";
import { IntroVideo } from "@/components/sections/intro-video";
import { Services, type ServicePhoto } from "@/components/sections/services";
import { drawnPortraitAnimation, type PortraitAnimation } from "@/lib/animation/schema";
import type { Readers } from "@/lib/readers";
import {
  HERO_COLOR_FILL_PROP,
  HERO_COLOR_LAYOUT,
  HERO_PHOTO_CARD_LAYOUTS,
  HERO_PROMISES_PROP,
  heroPromises,
  resolveHeroBackdropText,
  resolveHeroColorFill,
  resolveHeroFocusX,
  resolveHeroLayout,
  resolveHeroPhotoCard,
  resolveHeroPhotoCorners,
  type DoctorHeroLayout,
  resolveHeroPortraitSize,
  resolveHeroPosition,
  resolveHeroVeil,
} from "@/lib/doctor-hero";
import { HERO_VIDEO_PROP, heroVideoFiles, type HeroVideoFiles } from "@/lib/hero-video";
import { isFreeFrame, isPlainFrame } from "@/lib/image-frame";
import type { DoctorHeroInput, HeroPhotoCardData } from "@/lib/parts/presets/doctor-hero";
import { mapVideoCaptions, mapVideoPosters, mapVideoSources, videoAspectRatio } from "@/lib/intro-video";
import { resolveAboutLayout, resolveIntroVideoLayout } from "@/lib/people-layouts";
import { safeHref } from "@/lib/safe-urls";
import { resolveServicesLayout, resolveServicesPhoneLayout, SERVICES_PHONE_LAYOUT_PROP } from "@/lib/services-layout";
import { phoneHref } from "@/lib/shop-pure";
import { resolveTone } from "@/lib/tone";
import type { Locale } from "@/lib/types";
import { countProp, motionProps, sizeProp, textProp, type DrawsNothingMap, type RegistryMap } from "./props";

/** An intro video without a playable source draws nothing (its preset returns null). */
export const PEOPLE_DRAWS_NOTHING: DrawsNothingMap = {
  "intro-video": ({ props, readers }) => mapVideoSources(props.sources, readers.mediaUrl).length === 0,
};

/** A service's photo for the photo cards: null without a path or a URL it resolves to. */
function servicePhoto(src: string | null, alt: string, readers: Readers): ServicePhoto | null {
  const url = readers.mediaUrl(src);
  if (!src || !url) return null;
  const dims = readers.mediaDimensions(src);
  return { src, url, width: dims?.width ?? null, height: dims?.height ?? null, alt };
}

/** The site's phone as a `tel:` link for the hero's Call button; null when `contact.phone` is blank. */
function callHref(readers: Readers): string | null {
  const contact = readers.getContact();
  return contact.phone.trim() ? phoneHref(contact) : null;
}

/** `{ portraitAnimation }` for a stored entrance that parses (`PortraitAnimation`), else nothing: no key, so a site that never chose one draws as before. */
function portraitAnimationOf(stored: unknown): { portraitAnimation?: PortraitAnimation } {
  const drawn = drawnPortraitAnimation(stored);
  return drawn === undefined ? {} : { portraitAnimation: drawn };
}

/**
 * `{ photoCardData }` for the chosen photo card (RS-UI-HERO-CARD), else nothing: only on a look that draws one, and only when
 * the site holds the data. «Βαθμολογία Google» is Google's own figures (`rating.sources.google`), never the combined average.
 */
function photoCardDataOf(props: Record<string, unknown>, layout: DoctorHeroLayout, locale: Locale, readers: Readers): { photoCardData?: HeroPhotoCardData } {
  if (!HERO_PHOTO_CARD_LAYOUTS.includes(layout)) return {};
  const card = resolveHeroPhotoCard(props.photoCard);
  if (card === "none") return {};
  if (card === "rating") {
    const google = readers.getRating()?.sources?.google;
    return google && google.count > 0 ? { photoCardData: { kind: "rating", average: google.average, count: google.count } } : {};
  }
  const { hasHours, hours } = readers.getContactFacts(locale);
  return hasHours ? { photoCardData: { kind: "hours", hours, closures: readers.getHoursClosures(locale) } } : {};
}

/**
 * `{ portraitVideoData }` for the colour look's cut-out video (RS-UI-HERO-VIDEO), else nothing: no key without the still
 * photo it plays over, nor without a stored file a browser can play.
 */
function videoDataOf(stored: unknown, layout: DoctorHeroLayout, stillUrl: string | null, readers: Readers): { portraitVideoData?: HeroVideoFiles } {
  if (layout !== HERO_COLOR_LAYOUT || !stillUrl) return {};
  const files = heroVideoFiles(stored, readers.mediaUrl);
  return files ? { portraitVideoData: files } : {};
}

/**
 * What the doctor hero is handed from its props and the readers: its photos resolved, the booking setup, the phone.
 * The name and the specialty already live in `practice`; it falls back to them so the page never loses its <h1>
 * (audit-headings wants exactly one) when the hero's own props are blank.
 */
export function doctorHeroInput(props: Record<string, unknown>, locale: Locale, as: "h1" | "h2", readers: Readers): DoctorHeroInput {
  const portrait = (props.portrait as string | null | undefined) ?? null;
  const portraitDims = readers.mediaDimensions(portrait);
  const background = (props.background as string | null | undefined) ?? null;
  const backgroundDims = readers.mediaDimensions(background);
  // The mark of the centred layout is always `identity.logo` (also the header's mark), never a section prop.
  const logo = readers.getIdentity().logo;
  const logoDims = readers.mediaDimensions(logo);
  const practice = readers.getPractice(locale);
  // The online-booking button leads to the page that holds the Cal.com widget; none = no such button.
  const calcomHref = readers.getCalBookingHref();
  const layout = resolveHeroLayout(props.layout);
  // Read unconditionally (the editor/registry parity test lists what is read); handed on only when a point is typed.
  const promises = heroPromises(props[HERO_PROMISES_PROP]);
  // Read unconditionally too, for the same test.
  const video = props[HERO_VIDEO_PROP];
  const portraitUrl = readers.mediaUrl(portrait);
  return {
    layout,
    // The colour look's fill (RS-UI-S24): the key only for that look, so every other hero serialises exactly as before.
    ...(layout === HERO_COLOR_LAYOUT ? { colorFill: resolveHeroColorFill(props[HERO_COLOR_FILL_PROP]) } : {}),
    // «Σημεία με τικ» (RS-UI-S25): same rule, the key only when at least one point is typed.
    ...(promises.length > 0 ? { promises } : {}),
    // The photo card (RS-UI-HERO-CARD): no key unless one is chosen and has something to show.
    ...photoCardDataOf(props, layout, locale, readers),
    kicker: props.kicker as string | undefined,
    doctorName: (props.doctorName as string | undefined) || practice?.doctorName,
    specialty: (props.specialty as string | undefined) || practice?.specialty,
    trustLine: props.trustLine as string | undefined,
    portraitSrc: portrait,
    portraitUrl,
    portraitWidth: portraitDims?.width ?? null,
    portraitHeight: portraitDims?.height ?? null,
    portraitAlt: props.portraitAlt as string | undefined,
    ...videoDataOf(video, layout, portraitUrl, readers),
    backgroundSrc: background,
    backgroundUrl: readers.mediaUrl(background),
    backgroundWidth: backgroundDims?.width ?? null,
    backgroundHeight: backgroundDims?.height ?? null,
    backgroundVeil: resolveHeroVeil(props.backgroundVeil),
    backgroundPosition: resolveHeroPosition(props.backgroundPosition),
    // Not even the key when the section has none: a site that never chose one draws, and serialises, exactly as before
    // (`site-dump.ts` shows an undefined prop, so `undefined` would change the pinned fingerprint of the doctor's page).
    ...(props.backgroundFocusX === undefined ? {} : { backgroundFocusX: resolveHeroFocusX(props.backgroundFocusX) }),
    // Same rule as the focus above: no key when the section has none, so a site that never chose one serialises as before.
    ...(props.portraitSize === undefined ? {} : { portraitSize: resolveHeroPortraitSize(props.portraitSize) }),
    // Same rule: the key only when the Owner chose «Σβήνει πριν το κείμενο» (`clear`); the default draws today's hero.
    ...(resolveHeroBackdropText(props.backdropBehindText) === "clear" ? { backdropBehindText: "clear" as const } : {}),
    // Same rule again: the key only when the Owner chose «Ελεύθερη», never `false`.
    ...(isFreeFrame(props.portraitFrame) ? { portraitFree: true as const } : {}),
    // Same rule for «Τετράγωνες» (the colour look's frame corners): the key only when chosen, never `false`.
    ...(layout === HERO_COLOR_LAYOUT && resolveHeroPhotoCorners(props.photoCorners) === "square" ? { photoSquare: true as const } : {}),
    // Same rule for «Χωρίς φόντο»: the key only when chosen.
    ...(isPlainFrame(props.portraitFrame) ? { portraitPlain: true as const } : {}),
    // Same rule again: the key only for a valid entrance; anything else (a hover, a play, a typo) is not drawn.
    ...portraitAnimationOf(props.portraitAnimation),
    logoSrc: logo,
    logoUrl: readers.mediaUrl(logo),
    logoWidth: logoDims?.width ?? null,
    logoHeight: logoDims?.height ?? null,
    // A booking button, so it stays when «Εμφάνιση συνδέσμων» hides the listings.
    doctorAnytimeUrl: readers.getDoctorAnytimeBooking(),
    hasCalcom: calcomHref !== null,
    calcomHref: calcomHref ?? undefined,
    as,
    bookOnlineLabel: props.bookOnlineLabel as string | undefined,
    bookDoctorAnytimeLabel: props.bookDoctorAnytimeLabel as string | undefined,
    bookDoctorAnytimeSecondaryLabel: props.bookDoctorAnytimeSecondaryLabel as string | undefined,
    callHref: callHref(readers),
    callLabel: textProp(props.callLabel),
    // Only an explicit `true` opts in: an existing site without the key keeps its look.
    desktopButtons: props.desktopButtons === true,
  };
}

/**
 * The people sections (doctor hero, about the doctor, services, intro video).
 * One map per group (plan 34 §7.1), composed into `registry` by `../index.tsx`.
 */
export const PEOPLE_REGISTRY: RegistryMap = {
  "doctor-hero": ({ props, locale, as, readers, section }) => <DoctorHero {...doctorHeroInput(props, locale, as, readers)} {...motionProps({ readers, section })} />,
  "about-doctor": ({ props, as, readers, section }) => {
    const portrait = (props.portrait as string | null | undefined) ?? null;
    const dims = readers.mediaDimensions(portrait);
    return (
      <AboutDoctor
        layout={resolveAboutLayout(props.layout)}
        tone={resolveTone(props.tone, "surface")}
        kicker={props.kicker as string | undefined}
        title={props.title as string | undefined}
        body={props.body as string | undefined}
        linkLabel={textProp(props.linkLabel)}
        // Operator-typed, so gated: a site path or an http(s) link; anything else draws no button.
        linkHref={safeHref(props.linkHref)}
        portraitSrc={portrait}
        portraitUrl={readers.mediaUrl(portrait)}
        portraitWidth={dims?.width ?? null}
        portraitHeight={dims?.height ?? null}
        portraitAlt={props.portraitAlt as string | undefined}
        portraitCaption={textProp(props.portraitCaption)}
        {...(isFreeFrame(props.portraitFrame) ? { portraitFree: true as const } : {})}
        {...(isPlainFrame(props.portraitFrame) ? { portraitPlain: true as const } : {})}
        as={as}
        {...motionProps({ readers, section })}
      />
    );
  },
  services: ({ props, locale, as, readers, section }) => {
    // Each service's own page (`/services/<slug>`), when the site has them — [] otherwise, so `href` is null and the
    // card stays the plain block it always was (plan 33).
    // The page's long text also fills the accordion layout's opened rows.
    const pageOf = new Map(readers.getServicePages(locale).map((page) => [page.slug, page] as const));
    const layout = resolveServicesLayout(props.layout);
    // «Λίστα με σημάδια»'s picture, read first (the editor/registry parity test lists what is read) and handed to that look only.
    const sidePhoto = servicePhoto(textProp(props.photo) ?? null, textProp(props.photoAlt) ?? "", readers);
    return (
      <Services
        layout={layout}
        {...(layout === "ticked" ? { sidePhoto } : {})}
        phoneLayout={resolveServicesPhoneLayout(props[SERVICES_PHONE_LAYOUT_PROP])}
        services={readers.getPractice(locale).services.map((service) => ({
          slug: service.slug,
          name: service.name,
          description: service.description,
          duration: service.duration,
          iconSrc: readers.mediaUrl(service.icon),
          // Decorative like the URL above: the card's title names the service.
          icon: servicePhoto(service.icon, "", readers),
          href: pageOf.get(service.slug)?.path ?? null,
          photo: servicePhoto(service.image, service.imageAlt, readers),
          group: service.group,
          // The keys only when the Owner chose «Ελεύθερη» / «Ελεύθερο», never `false`.
          ...(service.imageFrame === "free" ? { photoFree: true as const } : {}),
          ...(service.iconFrame === "free" ? { iconFree: true as const } : {}),
          ...(service.imageFrame === "plain" ? { photoPlain: true as const } : {}),
          ...(service.iconFrame === "plain" ? { iconPlain: true as const } : {}),
          body: pageOf.get(service.slug)?.paragraphs ?? [],
        }))}
        kicker={props.kicker as string | undefined}
        title={props.title as string | undefined}
        defaultIcon={readers.mediaUrl(props.defaultIcon)}
        {...(isFreeFrame(props.defaultIconFrame) ? { defaultIconFree: true as const } : {})}
        {...(isPlainFrame(props.defaultIconFrame) ? { defaultIconPlain: true as const } : {})}
        limit={countProp(props.limit)}
        // The «all services» link of a shortened list goes to the services page, when the site has one.
        allServicesHref={readers.getServicesContext(locale).indexHref}
        as={as}
        size={sizeProp(props)}
        {...motionProps({ readers, section })}
      />
    );
  },
  // «Μια εισαγωγή» / «An introduction» (plan 33): a poster and one play button, then the browser's own
  // player; nothing is fetched until the visitor presses play. `sources[]` and `posters[]` name their
  // files as a site-root path (`/images/video/x.mp4`, the prefix the Worker answers byte ranges for) or a
  // `content/media/...` path, and `readers.mediaUrl` resolves the second form (`src/lib/intro-video.ts`).
  // The doctor's name only feeds the video's fallback accessible name.
  "intro-video": ({ props, locale, as, readers, section }) => (
    <IntroVideo
      layout={resolveIntroVideoLayout(props.layout)}
      kicker={textProp(props.kicker)}
      {...(props.hideKicker === true ? { hideKicker: true } : {})}
      title={textProp(props.title)}
      intro={textProp(props.intro)}
      videoTitle={textProp(props.videoTitle)}
      doctorName={readers.getPractice(locale).doctorName}
      sources={mapVideoSources(props.sources, readers.mediaUrl)}
      posters={mapVideoPosters(props.posters, readers.mediaUrl)}
      captions={mapVideoCaptions(props.captions, readers.mediaUrl)}
      aspectRatio={videoAspectRatio(props.width, props.height)}
      linkLabel={textProp(props.linkLabel)}
      // Operator-typed, so gated: a site path or an http(s) link; anything else draws no button.
      linkHref={safeHref(props.linkHref)}
      as={as}
      {...motionProps({ readers, section })}
    />
  ),
};
