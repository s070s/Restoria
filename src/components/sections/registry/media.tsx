import { ReviewsStrip } from "@/components/home/reviews-strip";
import { MapEmbed } from "@/components/sections/map-embed";
import { PhotoGallery } from "@/components/sections/photo-gallery";
import { PresenceLinks } from "@/components/sections/presence-links";
import { easyUseOn } from "@/lib/easy-use";
import { mapEmbedLoadsOnDemand, resolveMapHeight, resolvePresenceStyle, resolveReviewLinkStyle, resolveReviewsLayout } from "@/lib/media-layouts";
import { mapPhotoGalleryItems, resolveGalleryAspect, resolveGalleryAutoplay, resolveGalleryLayout, resolveGalleryLightbox } from "@/lib/photo-gallery";
import { presenceForPage } from "@/lib/presence-platforms";
import { safeHref } from "@/lib/safe-urls";
import { resolveTone } from "@/lib/tone";
import { countProp, motionProps, rhythmProp, sizeProp, stringListProp, textProp, type DrawsNothingMap, type RegistryMap } from "./props";

/** The map has no heading of its own: it does not take the page's h1 from the next section. */
export const MEDIA_DRAWS_NOTHING: DrawsNothingMap = {
  "map-embed": () => true,
};

/**
 * The reviews strip's card title, handed over only with the group look. The title is read on every call, before the
 * look is known, so the editor's parity test sees the field even when its proxy holds no look.
 */
function groupLinksTitle(props: Record<string, unknown>): { linksTitle?: string } {
  const linksTitle = textProp(props.linksTitle);
  return resolveReviewLinkStyle(props.linkStyle) === "group" ? { linksTitle } : {};
}

/**
 * The media sections (photo gallery, reviews strip, presence links, map).
 * One map per group (plan 34 §7.1), composed into `registry` by `../index.tsx`.
 */
export const MEDIA_REGISTRY: RegistryMap = {
  // A photo grid (plan 33, p33-15) by default, or masonry / focus carousel / stage (plan 34, D3), with an optional
  // lightbox. The photos resolve through the INJECTED readers, so a staged `blob:` override wins and the /admin
  // preview renders it too. Every keyword prop is read unconditionally (the editor's parity test).
  "photo-gallery": ({ props, as, readers, section }) => {
    const layout = resolveGalleryLayout(props.layout);
    // The mosaic's link (RS-UI-S19), read first whatever the layout. Operator-typed, so gated: a site path or an http(s) link.
    const linkLabel = textProp(props.linkLabel);
    const linkHref = safeHref(props.linkHref);
    return (
      <PhotoGallery
        kicker={props.kicker as string | undefined}
        title={props.title as string | undefined}
        intro={props.intro as string | undefined}
        aspect={resolveGalleryAspect(props.aspect)}
        layout={layout}
        lightbox={resolveGalleryLightbox(props.lightbox)}
        autoplay={resolveGalleryAutoplay(props.autoplay)}
        photos={mapPhotoGalleryItems(props.photos, readers)}
        as={as}
        size={sizeProp(props)}
        // No key for any other layout: `site-dump.ts` shows an undefined prop, so a site without the mosaic would change.
        {...(layout === "mosaic" ? { linkLabel, linkHref } : {})}
        {...motionProps({ readers, section })}
      />
    );
  },
  "reviews-strip": ({ props, locale, as, readers, section }) => (
    <ReviewsStrip
      locale={locale}
      rating={readers.getRating()}
      testimonials={readers.getTestimonials(locale)}
      presence={readers.getPresence()}
      // The single "all reviews" link points at `/reviews` only when the site serves that page.
      reviewsRoutable={readers.getNav(locale).routableSlugs.has("reviews")}
      kicker={props.kicker as string | undefined}
      title={props.title as string | undefined}
      limit={countProp(props.limit)}
      note={textProp(props.note)}
      basedOn={textProp(props.basedOn)}
      cta={textProp(props.cta)}
      reviewSources={stringListProp(props.reviewSources)}
      allOn={textProp(props.allOn)}
      rhythm={rhythmProp(props.rhythm)}
      layout={resolveReviewsLayout(props.layout)}
      // Handed over only for the cards and the group (the title only for the group), so a strip that never stored the
      // choice gets exactly the props it always got (a prop set to undefined still changes the server's children).
      {...(resolveReviewLinkStyle(props.linkStyle) !== "plain" ? { linkStyle: resolveReviewLinkStyle(props.linkStyle) } : {})}
      {...groupLinksTitle(props)}
      {...(easyUseOn(readers.getSite()) ? { easy: true } : {})}
      tone={resolveTone(props.tone, "surface")}
      as={as}
      size={sizeProp(props)}
      {...motionProps({ readers, section })}
    />
  ),
  "presence-links": ({ props, readers, section, pageHasMap }) => (
    <PresenceLinks
      presence={presenceForPage(readers.getPresence(), pageHasMap === true)}
      vertical={readers.getVertical()}
      title={props.title as string | undefined}
      labels={props.labels as Partial<Record<string, string>> | undefined}
      rhythm={rhythmProp(props.rhythm)}
      style={resolvePresenceStyle(props.style)}
      {...motionProps({ readers, section })}
    />
  ),
  "map-embed": ({ props, locale, readers, section }) => {
    const contact = readers.getContact();
    return (
      <MapEmbed
        googleMapsUrl={readers.getPresence().googleMaps}
        coords={contact.coords}
        // The address in this page's language: the map's search and pin label.
        addressQuery={readers.getContactFacts(locale).address.full}
        embedUrl={props.embedUrl as string | undefined}
        // Only a literal `true` keeps the click-to-load card: "true", 1, null, "" and a missing prop load on demand (plan 41).
        requireConsent={!mapEmbedLoadsOnDemand(props.requireConsent)}
        height={resolveMapHeight(props.height)}
        {...(easyUseOn(readers.getSite()) ? { easy: true } : {})}
        {...motionProps({ readers, section })}
      />
    );
  },
};
