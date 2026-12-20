import type { ReactNode } from "react";
import { HeroCutoutVideoLazy } from "@/components/sections/hero-cutout-video-lazy";
import { HeroHoursTodayLazy } from "@/components/sections/hero-hours-today-lazy";
import { AccordionOpenAll } from "@/components/shared/animation-runtime-lazy";
import { PhotoGalleryLightbox } from "@/components/sections/photo-gallery-lightbox";
import { Carousel } from "@/components/shared/carousel-lazy";
import { GalleryOpenButton } from "@/components/shared/gallery-open-button";
import { OPEN_ALL_MIN_ITEMS } from "@/lib/easy-use";
import type { CarouselRecipe, Recipe } from "@/lib/parts/recipes";
import type { BoxPart, Part } from "@/lib/parts/schema";
import type { RenderContext } from "./context";

/*
 * The client islands a preset's box may be (plan 42 phase 3, wave D): the shared carousel, the photo gallery's
 * lightbox and a picture's open button — today's own components, placed by the part renderer, so they look, load and
 * behave as before (the carousel's and the viewer's code still load only on a page that shows one).
 */

/** Draws one part (render-part's `renderPart`, handed in so the two files do not import each other). */
type DrawPart = (part: Part, context: RenderContext) => ReactNode;

/** The drawn children of a child box (the carousel's slides or its thumbnails), or none without that box. */
function drawnChildrenOf(box: Part | undefined, context: RenderContext, draw: DrawPart): ReactNode[] {
  if (!box || box.kind !== "box") return [];
  return (box.children ?? []).map((child) => draw(child, context));
}

/**
 * A preset's carousel: today's `Carousel` with its first child box's parts as the slides and, when the recipe's
 * pager shows pictures, its second child box's parts as the thumbnails.
 */
export function renderPresetCarousel(box: BoxPart, carousel: CarouselRecipe, className: string, context: RenderContext, draw: DrawPart): ReactNode {
  const [slidesBox, thumbsBox] = box.children ?? [];
  const slides = drawnChildrenOf(slidesBox, context, draw);
  const thumbs = thumbsBox ? drawnChildrenOf(thumbsBox, context, draw) : undefined;
  return (
    <Carousel
      key={box.id}
      labels={carousel.labels}
      perView={carousel.perView}
      pager={carousel.pager}
      thumbs={thumbs}
      autoplay={carousel.autoplay}
      {...(carousel.easy ? { easy: carousel.easy } : {})}
      className={className || undefined}
    >
      {slides}
    </Carousel>
  );
}

/**
 * A preset's box that is the photo gallery's lightbox (its click handler around the photos), a picture's open button
 * or a long run of open/close rows under its open-all button; undefined for any other box.
 */
export function presetIslandBox(box: BoxPart, recipe: Recipe, children: ReactNode): ReactNode | undefined {
  // RS-UI-C01 «Εύκολη χρήση»: the accordion's one open-or-close-all button, for rows a preset draws itself.
  const words = recipe.accordion;
  if (words?.openAll && words.closeAll && (box.children?.length ?? 0) >= OPEN_ALL_MIN_ITEMS) {
    return (
      <AccordionOpenAll key={box.id} openLabel={words.openAll} closeLabel={words.closeAll}>
        {children}
      </AccordionOpenAll>
    );
  }
  if (recipe.lightbox) {
    return (
      <PhotoGalleryLightbox key={box.id} photos={recipe.lightbox.photos} labels={recipe.lightbox.labels}>
        {children}
      </PhotoGalleryLightbox>
    );
  }
  if (recipe.opens) {
    return (
      <GalleryOpenButton key={box.id} index={recipe.opens.index} label={recipe.opens.label} frameClass={recipe.className}>
        {children}
      </GalleryOpenButton>
    );
  }
  if (recipe.cutoutVideo) return <HeroCutoutVideoLazy key={box.id} {...recipe.cutoutVideo} />;
  // The island draws its own two texts, so the box's children are not drawn.
  if (recipe.todayHours) {
    const { hours, closures, todayLabel, closedLabel } = recipe.todayHours;
    return (
      <HeroHoursTodayLazy
        key={box.id}
        hours={hours}
        closures={closures}
        todayLabel={todayLabel}
        closedLabel={closedLabel}
        className={recipe.className || undefined}
      />
    );
  }
  return undefined;
}
